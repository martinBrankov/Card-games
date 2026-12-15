import { heroes, catalog, spec, price } from './catalog.mjs'
import { setTimeout as delay } from 'node:timers/promises'

import { readFile } from 'node:fs/promises'

// The runner accepts only these local illustrations, never an input URL or path.
const sprint = { fox: 14500, acorn: 700, log: 1800, rock: 950, sign: 1200, fir: 850, maple: 1500 }
const laurel = { squad: 5200, builder: 4200, scout: 4400, heavy: 5200, breaker: 5200, chief: 6500 }
const sizes = { 'sprint-fox': 1, 'sprint-track': 5, sprint: 7, laurel: 6 }
async function imageSpec(id, models) {
  const folder = models === laurel ? './laurel/' : './sprint/'
  const image = await readFile(new URL(folder + id + '.webp', import.meta.url))
  if (image.toString('ascii', 8, 12) !== 'WEBP' || image.length > 2000000) throw new SafeError('Invalid reference.')
  return {
    image_url: 'data:image/webp;base64,' + image.toString('base64'),
    model_type: 'smart-topology',
    ai_model: 'meshy-t2.5',
    target_polycount: models[id],
    should_texture: true,
    texture_model: 'meshy-7',
    texture_resolution: '2k',
    target_formats: ['glb'],
  }
}

const wolf = {
  prompt:
    'One adult silver-gray timber wolf for a stylized woodland adventure game. Athletic realistic proportions, long muzzle, amber eyes, dark charcoal saddle, pale cream chin and chest, pointed ears, bushy tail hanging low. Sculpted angular tufts with hand-painted soft color transitions. Neutral standing pose with four separate straight legs, paws flat and spaced for rigging, mouth closed, symmetrical. Full body only, no scenery, base or accessories.',
  ai_model: 'meshy-t2.5',
  target_polycount: 12000,
  should_texture: true,
  texture_model: 'meshy-7',
  texture_resolution: '2k',
  target_formats: ['glb'],
}

export class SafeError extends Error {}

// Never include a response body, a signed URL or a raw network error in public logs.
export async function run(env, request = fetch, wait = delay, save) {
  const key = env.MESHY_API_KEY?.trim()
  if (!key) throw new SafeError('Missing MESHY_APPY_KEY or MESHY_API_KEY in Actions secrets.')
  const check = env.MODE === 'check'
  if (
    !check &&
    !(
      ['wolf', 'heroes', 'full', ...Object.keys(sizes)].includes(env.MODE) &&
      env.ORDER_ALLOWED === 'true' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
      env.GITHUB_REF === 'refs/heads/main' &&
      env.GITHUB_RUN_ATTEMPT === '1' &&
      env.GITHUB_ACTOR === env.GITHUB_REPOSITORY_OWNER &&
      env.GITHUB_REPOSITORY_OWNER &&
      env.GITHUB_TRIGGERING_ACTOR === env.GITHUB_REPOSITORY_OWNER
    )
  ) {
    throw new SafeError('Use a new owner-confirmed manual run on main for a paid order.')
  }

  async function api(path, body) {
    const response = await request('https://api.meshy.ai/openapi/' + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) {
      if (path === 'v2/balance' && [404, 405].includes(response.status)) return api('v1/balance')
      throw new SafeError('Meshy API returned HTTP ' + response.status)
    }
    const data = await response.json()
    const seconds = Number(response.headers.get('retry-after')) || 5
    return { data, pause: Math.max(2, seconds) * 1000 }
  }

  async function balance() {
    const { data } = await api('v2/balance')
    if (!Number.isFinite(data?.balance)) throw new SafeError('Unexpected balance response.')
    return data.balance
  }
  if (check) {
    await balance()
    return
  }
  if (env.MODE === 'wolf') return generate(wolf)
  const fromImage = Object.hasOwn(sizes, env.MODE)
  const expected = fromImage ? sizes[env.MODE] : env.MODE === 'heroes' ? 12 : 36
  const models = env.MODE === 'laurel' ? laurel : sprint
  const ids = fromImage ? Object.keys(models).slice(0, expected) : Object.keys(env.MODE === 'heroes' ? heroes : catalog)
  if (ids.length !== expected || price !== 15 || typeof save !== 'function') {
    throw new SafeError('Unexpected batch settings.')
  }
  if ((await balance()) < ids.length * price)
    throw new SafeError('Insufficient credits for this batch. No order submitted.')
  // Validate all files before the first billable request.
  const inputs = new Map(await Promise.all(ids.map(async (id) => [id, fromImage ? await imageSpec(id, models) : spec(id)])))
  // Finish both in-flight requests before propagating a failure. Never retry a billable call.
  for (let i = 0; i < ids.length; i += 2) {
    const pair = ids.slice(i, i + 2)
    const settled = await Promise.allSettled(
      pair.map(async (id) => {
        const file = await generate(inputs.get(id))
        await save(id, file)
      }),
    )
    const failure = settled.find((item) => item.status === 'rejected')
    if (failure) throw failure.reason
  }
  return ids.length

  async function generate(settings) {
    // Never retry the billable POST, even if a response gets lost.
    const image = !!settings.image_url
    let task = await api(image ? 'v1/image-to-3d' : 'v2/text-to-3d', settings)
    const id = image ? task.data?.result : task.data?.id
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new SafeError('Missing task ID.')
    if (image) task.data = { status: 'PENDING' }
    const deadline = Date.now() + 20 * 60 * 1000
    while (['PENDING', 'IN_PROGRESS'].includes(task.data.status)) {
      if (Date.now() + task.pause > deadline) throw new SafeError('Timed out. Check Meshy before ordering again.')
      await wait(task.pause)
      task = await api((image ? 'v1/image-to-3d/' : 'v2/tasks/') + id)
    }
    if (task.data.status !== 'SUCCEEDED') throw new SafeError('Task did not succeed. Check Meshy.')
    if (task.data.consumed_credits != null && task.data.consumed_credits > price) {
      throw new SafeError('Unexpected credit charge. Stopping before further orders.')
    }
    const url = new URL((image ? task.data : task.data.output).model_urls.glb)
    if (url.origin !== 'https://assets.meshy.ai' || url.username || url.password) {
      throw new SafeError('Unexpected model host.')
    }
    const file = await request(url, { redirect: 'error', signal: AbortSignal.timeout(90000) })
    if (!file.ok) throw new SafeError('Model download failed.')
    const bytes = Buffer.from(await file.arrayBuffer())
    if (
      bytes.length < 20 ||
      bytes.toString('ascii', 0, 4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 ||
      bytes.readUInt32LE(8) !== bytes.length
    ) {
      throw new SafeError('Invalid GLB file.')
    }
    return bytes
  }
}
