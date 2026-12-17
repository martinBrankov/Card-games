import { heroes, catalog, spec, price } from './catalog.mjs'
import { setTimeout as delay } from 'node:timers/promises'

import { readFile } from 'node:fs/promises'

// The runner accepts only these local illustrations, never an input URL or path.
const sprint = { fox: 14500, acorn: 700, log: 1800, rock: 950, sign: 1200, fir: 850, maple: 1500 }
const laurel = { squad: 5200, builder: 4200, scout: 4400, heavy: 5200, breaker: 5200, chief: 6500 }
const towers = { 'tower-archer': 6000, 'tower-ballista': 6500 }
const defenders = { legatus: 6500, druid: 6500, gate: 7000 }
const forge = { forge: 7000 }
const village = { hospital: 7000, barracks: 7000, farm: 7000 }
const gateOnly = { gate: defenders.gate }
const sizes = { 'laurel-forge': 1, 'laurel-village': 3, 'laurel-gate': 1, 'laurel-heroes': 3, 'laurel-towers': 2, 'sprint-fox': 1, 'sprint-track': 5, sprint: 7, laurel: 6 }
async function imageSpec(id, models) {
  const folder = models === forge || models === village || models === gateOnly || models === towers || models === defenders ? '../../app/public/asset-packs/laurel-pass/' : models === laurel ? './laurel/' : './sprint/'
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
      ['wolf', 'heroes', 'full', 'laurel-motion', ...Object.keys(sizes)].includes(env.MODE) &&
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
  const rig = env.MODE === 'laurel-motion'
  const fromImage = Object.hasOwn(sizes, env.MODE)
  const cost = rig ? 5 : price
  if (env.MODE === 'wolf') return generate(wolf)
  const expected = rig ? 6 : fromImage ? sizes[env.MODE] : env.MODE === 'heroes' ? 12 : 36
  const withHeroes = env.MODE === 'laurel-heroes'
  const models = env.MODE === 'laurel-forge' ? forge : env.MODE === 'laurel-village' ? village : env.MODE === 'laurel-gate' ? gateOnly : withHeroes ? defenders : env.MODE === 'laurel-towers' ? towers : env.MODE === 'laurel' ? laurel : sprint
  const ids = rig ? Object.keys(laurel) : fromImage ? Object.keys(models).slice(0, expected) : Object.keys(env.MODE === 'heroes' ? heroes : catalog)
  if (ids.length !== expected || price !== 15 || typeof save !== 'function') {
    throw new SafeError('Unexpected batch settings.')
  }
  if ((await balance()) < ids.length * cost + (withHeroes ? 10 : 0))
    throw new SafeError('Insufficient credits for this batch. No order submitted.')
  // Validate all files before the first billable request.
  // Pin the six public, unrigged source models. Do not feed imported animation files back to Meshy.
  const source = 'https://raw.githubusercontent.com/martinBrankov/Card-games/0fd4a28edd305aae54a3db8cae3f450b432151b1/app/public/asset-packs/laurel-pass/'
  const inputs = new Map(await Promise.all(ids.map(async (id) => {
    if (rig) return [id, { model_url: source + id + '.glb', animation_type: 'biped', height_meters: 1.8 }]
    return [id, fromImage ? await imageSpec(id, models) : spec(id)]
  })))
  // Finish both in-flight requests before propagating a failure. Never retry a billable call.
  for (let i = 0; i < ids.length; i += 2) {
    const pair = ids.slice(i, i + 2)
    const settled = await Promise.allSettled(
      pair.map(async (id) => {
        const result = await generate(inputs.get(id), rig)
        if (!rig) await save(id, fromImage ? result.bytes : result)
        if (rig || (withHeroes && id !== 'gate')) {
          const motion = rig ? result : await generate({ input_task_id: result.taskId, animation_type: 'biped', height_meters: 1.8 }, true)
          const clips = motion.result?.basic_animations
          if (!clips?.walking_glb_url || !clips.running_glb_url) throw new SafeError('Missing basic animations. Inspect Meshy before reordering.')
          await save(id + '-walk', await download(clips.walking_glb_url))
          await save(id + '-run', await download(clips.running_glb_url))
        }
      }),
    )
    const failure = settled.find((item) => item.status === 'rejected')
    if (failure) throw failure.reason
  }
  return ids.length

  async function generate(settings, rig = false) {
    // Never retry the billable POST, even if a response gets lost.
    const image = !!settings.image_url
    const endpoint = rig ? 'v1/rigging' : image ? 'v1/image-to-3d' : 'v2/text-to-3d'
    let task = await api(endpoint, settings)
    const id = image || rig ? task.data?.result : task.data?.id
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new SafeError('Missing task ID.')
    if (image || rig) task.data = { status: 'PENDING' }
    const deadline = Date.now() + 20 * 60 * 1000
    while (['PENDING', 'IN_PROGRESS'].includes(task.data.status)) {
      if (Date.now() + task.pause > deadline) throw new SafeError('Timed out. Check Meshy before ordering again.')
      await wait(task.pause)
      task = await api((image || rig ? endpoint + '/' : 'v2/tasks/') + id)
    }
    if (task.data.status !== 'SUCCEEDED') throw new SafeError('Task did not succeed. Check Meshy.')
    if (task.data.consumed_credits != null && task.data.consumed_credits > (rig ? 5 : price)) {
      throw new SafeError('Unexpected credit charge. Stopping before further orders.')
    }
    if (rig) return task.data
    const bytes = await download((image ? task.data : task.data.output).model_urls.glb)
    return image ? { bytes, taskId: id } : bytes
  }

  async function download(link) {
    const url = new URL(link)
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
