import { setTimeout as delay } from 'node:timers/promises'

const wolf = {
  prompt: 'One adult silver-gray timber wolf for a stylized woodland adventure game. Athletic realistic proportions, long muzzle, amber eyes, dark charcoal saddle, pale cream chin and chest, pointed ears, bushy tail hanging low. Sculpted angular tufts with hand-painted soft color transitions. Neutral standing pose with four separate straight legs, paws flat and spaced for rigging, mouth closed, symmetrical. Full body only, no scenery, base or accessories.',
  ai_model: 'meshy-t2.5',
  target_polycount: 12000,
  should_texture: true,
  texture_model: 'meshy-7',
  texture_resolution: '2k',
  target_formats: ['glb'],
}

export class SafeError extends Error {}

// Never include a response body, a signed URL or a raw network error in public logs.
export async function run(env, request = fetch, wait = delay) {
  const key = env.MESHY_API_KEY?.trim()
  if (!key) throw new SafeError('Missing MESHY_APPY_KEY or MESHY_API_KEY in Actions secrets.')
  const check = env.MODE === 'check'
  if (!check && !(env.MODE === 'wolf' && env.ORDER_ALLOWED === 'true' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main' &&
      env.GITHUB_RUN_ATTEMPT === '1' && env.GITHUB_ACTOR === env.GITHUB_REPOSITORY_OWNER &&
      env.GITHUB_REPOSITORY_OWNER)) {
    throw new SafeError('Use a new owner-confirmed manual run on main for a single paid order.')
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

  if (check) {
    const { data } = await api('v2/balance')
    if (!Number.isFinite(data?.balance)) throw new SafeError('Unexpected balance response.')
    return
  }

  // Never retry the billable POST, even if a response gets lost.
  let task = await api('v2/text-to-3d', wolf)
  const id = task.data?.id
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new SafeError('Missing task ID.')
  const deadline = Date.now() + 20 * 60 * 1000
  while (['PENDING', 'IN_PROGRESS'].includes(task.data.status)) {
    if (Date.now() + task.pause > deadline) throw new SafeError('Timed out. Check Meshy before ordering again.')
    await wait(task.pause)
    task = await api('v2/tasks/' + id)
  }
  if (task.data.status !== 'SUCCEEDED') throw new SafeError('Task did not succeed. Check Meshy.')
  const url = new URL(task.data.output.model_urls.glb)
  if (url.origin !== 'https://assets.meshy.ai' || url.username || url.password) {
    throw new SafeError('Unexpected model host.')
  }
  const file = await request(url, { redirect: 'error', signal: AbortSignal.timeout(90000) })
  if (!file.ok) throw new SafeError('Model download failed.')
  const bytes = Buffer.from(await file.arrayBuffer())
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
    throw new SafeError('Invalid GLB file.')
  }
  return bytes
}
