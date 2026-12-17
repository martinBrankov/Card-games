import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from './client.mjs'
import { mergeMotion } from './motion.mjs'

const read = { MESHY_API_KEY: 'test-token', MODE: 'check', GITHUB_EVENT_NAME: 'push' }
const order = {
  ...read,
  MODE: 'wolf',
  ORDER_ALLOWED: 'true',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_RUN_ATTEMPT: '1',
  GITHUB_ACTOR: 'owner',
  GITHUB_TRIGGERING_ACTOR: 'owner',
  GITHUB_REPOSITORY_OWNER: 'owner',
}

test('push only reads the balance, which is not returned', async () => {
  let calls = 0
  const result = await run(read, async (url, opts) => {
    calls++
    assert.equal(url, 'https://api.meshy.ai/openapi/v2/balance')
    assert.equal(opts.method, 'GET')
    assert.equal(opts.headers.Authorization, 'Bearer test-token')
    assert.equal(opts.redirect, 'error')
    return Response.json({ balance: 0 })
  })
  assert.equal(calls, 1)
  assert.equal(result, undefined)
})

test('fallback only on missing endpoint, still read-only', async () => {
  const calls = []
  await run(read, async (url, opts) => {
    calls.push(opts.method + ' ' + new URL(url).pathname)
    return calls.length === 1 ? new Response(null, { status: 404 }) : Response.json({ balance: 1 })
  })
  assert.deepEqual(calls, ['GET /openapi/v2/balance', 'GET /openapi/v1/balance'])
})

test('missing secret, malformed balance and rejected credentials fail safely', async () => {
  await assert.rejects(run({}, assert.fail), /Missing MESHY/)
  await assert.rejects(
    run(read, () => Response.json({})),
    /Unexpected balance/,
  )
  await assert.rejects(
    run(read, () => new Response('private', { status: 401 })),
    { message: 'Meshy API returned HTTP 401' },
  )
})

test('push, unconfirmed, non-owner, other branch and rerun cannot place orders', async () => {
  for (const change of [
    { GITHUB_EVENT_NAME: 'push' },
    { ORDER_ALLOWED: 'false' },
    { GITHUB_ACTOR: 'other' },
    { GITHUB_REF: 'refs/heads/topic' },
    { GITHUB_RUN_ATTEMPT: '2' },
    { MODE: 'unknown' },
  ])
    await assert.rejects(run({ ...order, ...change }, assert.fail), /owner-confirmed/)
})

test('one order, polling, then a separate download without credentials', async () => {
  const methods = []
  const glb = Buffer.from('676c54460200000018000000040000004a534f4e7b7d2020', 'hex')
  const result = await run(
    order,
    async (url, opts) => {
      methods.push(opts.method ?? 'GET')
      if (methods.length === 1) {
        assert.equal(url, 'https://api.meshy.ai/openapi/v2/text-to-3d')
        assert.deepEqual(JSON.parse(opts.body).target_formats, ['glb'])
        return Response.json({ id: 'task-1', status: 'PENDING' })
      }
      if (methods.length === 2) {
        assert.equal(url, 'https://api.meshy.ai/openapi/v2/tasks/task-1')
        return Response.json({
          status: 'SUCCEEDED',
          output: { model_urls: { glb: 'https://assets.meshy.ai/model.glb' } },
        })
      }
      assert.equal(opts.headers, undefined)
      assert.equal(opts.redirect, 'error')
      return new Response(glb)
    },
    async () => {},
  )
  assert.deepEqual(methods, ['POST', 'GET', 'GET'])
  assert.deepEqual(result, glb)
})

test('never retries a failed order', async () => {
  let count = 0
  await assert.rejects(
    run(order, () => {
      count++
      return new Response(null, { status: 503 })
    }),
    /HTTP 503/,
  )
  assert.equal(count, 1)
})

import { catalog, heroes } from './catalog.mjs'
for (const mode of ['heroes', 'full']) {
  const count = mode === 'full' ? 36 : 12
  const batch = { ...order, MODE: mode }
  test(mode + ' rejects missing confirmation, push, nonowner, rerun and insufficient credits before POST', async () => {
    for (const change of [
      { ORDER_ALLOWED: 'false' },
      { GITHUB_EVENT_NAME: 'push' },
      { GITHUB_TRIGGERING_ACTOR: 'other' },
      { GITHUB_RUN_ATTEMPT: '2' },
    ]) {
      await assert.rejects(run({ ...batch, ...change }, assert.fail, undefined, assert.fail), /owner-confirmed/)
    }
    await assert.rejects(
      run(
        batch,
        (url, opts) => {
          assert.equal(opts.method, 'GET')
          return Response.json({ balance: count * 15 - 1 })
        },
        undefined,
        assert.fail,
      ),
      /Insufficient/,
    )
  })
  for (const fail of [false, true])
    test(mode + (fail ? ' stops after failed pair' : ' orders fixed, unique models'), async () => {
      const posted = new Set(),
        saved = new Set()
      const file = Buffer.from('676c54460200000018000000040000004a534f4e7b7d2020', 'hex')
      const result = run(
        batch,
        async (url, opts) => {
          if (String(url).endsWith('balance')) return Response.json({ balance: count * 15 })
          if (opts.method === 'POST') {
            const p = JSON.parse(opts.body)
            assert.equal(p.ai_model, 'meshy-t2.5')
            assert.equal(p.texture_resolution, '2k')
            assert.equal(p.texture_model, 'meshy-7')
            assert.ok(p.prompt.length <= 800 && !posted.has(p.prompt))
            posted.add(p.prompt)
            if (fail && posted.size === 1) return new Response(null, { status: 503 })
            return Response.json({ id: 'model-' + posted.size, status: 'PENDING' })
          }
          if (String(url).includes('/tasks/'))
            return Response.json({
              status: 'SUCCEEDED',
              consumed_credits: 15,
              output: { model_urls: { glb: 'https://assets.meshy.ai/item.glb' } },
            })
          assert.equal(opts.headers, undefined)
          return new Response(file)
        },
        async () => {},
        async (id, data) => {
          saved.add(id)
          assert.deepEqual(data, file)
        },
      )
      if (fail) {
        await assert.rejects(result, /HTTP 503/)
        assert.equal(posted.size, 2)
        assert.equal(saved.size, 1)
      } else {
        assert.equal(await result, count)
        assert.deepEqual(saved, new Set(Object.keys(mode === 'full' ? catalog : heroes)))
        assert.equal(posted.size, count)
      }
    })
}

for (const [mode, count] of [['sprint-fox', 1], ['sprint-track', 5], ['sprint', 7], ['laurel', 6], ['laurel-towers', 2], ['laurel-gate', 1], ['laurel-village', 3], ['laurel-forge', 1]]) {
  test(mode + ' uses only fixed references with owner confirmation and sufficient balance', async () => {
    const env = { ...order, MODE: mode }
    await assert.rejects(run({ ...env, ORDER_ALLOWED: 'false' }, assert.fail, undefined, assert.fail), /owner-confirmed/)
    await assert.rejects(run({ ...env, GITHUB_RUN_ATTEMPT: '2' }, assert.fail, undefined, assert.fail), /owner-confirmed/)
    await assert.rejects(run(env, (_, req) => {
      assert.equal(req.method, 'GET')
      return Response.json({ balance: count * 15 - 1 })
    }, undefined, assert.fail), /Insufficient/)
    const inputs = new Set(), saved = new Set()
    const result = await run(env, async (url, opts) => {
      if (String(url).endsWith('/balance')) return Response.json({ balance: count * 15 })
      if (opts.method === 'POST') {
        assert.equal(url, 'https://api.meshy.ai/openapi/v1/image-to-3d')
        const input = JSON.parse(opts.body)
        assert.match(input.image_url, /^data:image[/]webp;base64,UklGR/)
        assert.equal(input.model_type, 'smart-topology')
        assert.equal(input.ai_model, 'meshy-t2.5')
        assert.equal(input.texture_model, 'meshy-7')
        assert.equal(input.texture_resolution, '2k')
        inputs.add(input.image_url)
        return Response.json({ result: 'image-' + inputs.size })
      }
      if (String(url).includes('/v1/image-to-3d/image-')) {
        return Response.json({ status: 'SUCCEEDED', model_urls: { glb: 'https://assets.meshy.ai/example.glb' } })
      }
      assert.equal(opts.headers, undefined)
      return new Response(Buffer.from('676c54460200000018000000040000004a534f4e7b7d2020', 'hex'))
    }, async () => {}, async (id) => saved.add(id))
    assert.equal(result, count)
    assert.equal(inputs.size, count)
    const names = mode === 'laurel-forge' ? ['forge'] : mode === 'laurel-village' ? ['hospital', 'barracks', 'farm'] : mode === 'laurel-gate' ? ['gate'] : mode === 'laurel-towers' ? ['tower-archer', 'tower-ballista'] : mode === 'laurel' ? ['squad', 'builder', 'scout', 'heavy', 'breaker', 'chief'] : ['fox', 'acorn', 'log', 'rock', 'sign', 'fir', 'maple']
    assert.deepEqual(saved, new Set(names.slice(0, count)))
  })
}

test('laurel-motion uses six paid rigs, with both built-in clips and no animation orders', async () => {
  const env = { ...order, MODE: 'laurel-motion' }
  for (const change of [{ ORDER_ALLOWED: 'false' }, { GITHUB_RUN_ATTEMPT: '2' }, { GITHUB_EVENT_NAME: 'push' }, { GITHUB_ACTOR: 'other' }])
    await assert.rejects(run({ ...env, ...change }, assert.fail, undefined, assert.fail), /owner-confirmed/)
  await assert.rejects(run(env, (_, req) => {
    assert.equal(req.method, 'GET')
    return Response.json({ balance: 29 })
  }, undefined, assert.fail), /Insufficient/)
  const names = ['squad', 'builder', 'scout', 'heavy', 'breaker', 'chief']
  const inputs = [], saved = []
  const result = await run(env, async (url, opts) => {
    if (String(url).endsWith('/balance')) return Response.json({ balance: 30 })
    if (opts.method === 'POST') {
      assert.equal(url, 'https://api.meshy.ai/openapi/v1/rigging')
      const data = JSON.parse(opts.body)
      assert.match(data.model_url, /^https:\/\/raw\.githubusercontent\.com\/martinBrankov\/Card-games\/[a-f0-9]{40}\/app\/public\/asset-packs\/laurel-pass\/[a-z]+\.glb$/)
      assert.equal(data.animation_type, 'biped')
      inputs.push(data.model_url.split('/').pop())
      return Response.json({ result: 'rig-' + inputs.length })
    }
    if (String(url).includes('/v1/rigging/rig-')) return Response.json({
      status: 'SUCCEEDED', consumed_credits: 5, result: { basic_animations: {
        walking_glb_url: 'https://assets.meshy.ai/walk.glb', running_glb_url: 'https://assets.meshy.ai/run.glb',
      } },
    })
    assert.equal(opts.headers, undefined)
    return new Response(Buffer.from('676c54460200000018000000040000004a534f4e7b7d2020', 'hex'))
  }, async () => {}, async (id) => saved.push(id))
  assert.equal(result, 6)
  assert.deepEqual(inputs, names.map(id => id + '.glb'))
  assert.deepEqual(saved.sort(), names.flatMap(id => [id + '-walk', id + '-run']).sort())
})

test('motion import remaps joints by name and only appends animation buffers', () => {
  function fixture(names, index, value) {
    const json = Buffer.from(JSON.stringify({
      buffers: [{ byteLength: 24 }],
      bufferViews: [{ buffer: 0, byteLength: 4 }, { buffer: 0, byteOffset: 4, byteLength: 12 }],
      accessors: [{ bufferView: 0 }, { bufferView: 1 }],
      nodes: names.map(name => ({ name })), skins: [{ joints: [index] }],
      animations: [{
        channels: [{ target: { node: index, path: 'translation' }, sampler: 0 }],
        samplers: [{ input: 0, output: 1 }],
      }],
    }))
    const length = Math.ceil(json.length / 4) * 4
    const data = Buffer.alloc(28 + length + 24, 32)
    data.write('glTF')
    data.writeUInt32LE(2, 4)
    data.writeUInt32LE(data.length, 8)
    data.writeUInt32LE(length, 12)
    data.write('JSON', 16)
    json.copy(data, 20)
    data.writeUInt32LE(24, 20 + length)
    data.write('BIN\0', 24 + length)
    data.writeFloatLE(value, 32 + length)
    return data
  }
  const walk = fixture(['Hips', 'Body'], 0, 1)
  const result = mergeMotion(walk, fixture(['Body', 'Hips'], 1, 2))
  const end = 20 + result.readUInt32LE(12)
  const model = JSON.parse(result.toString('utf8', 20, end))
  assert.equal(result.readUInt32LE(8), result.length)
  assert.deepEqual(model.animations.map(clip => clip.name), ['Walk', 'Run'])
  assert.equal(model.animations[1].channels[0].target.node, 0)
  assert.equal(model.buffers[0].byteLength, 40)
  const { output } = model.animations[1].samplers[0]
  assert.equal(result.readFloatLE(end + 8 + model.bufferViews[model.accessors[output].bufferView].byteOffset), 2)
  assert.throws(() => mergeMotion(walk, fixture(['Other'], 0, 3)), /skeletons/)
})

test('laurel-heroes caps the order at three models and two biped rigs', async () => {
  const env = { ...order, MODE: 'laurel-heroes' }
  await assert.rejects(run({ ...env, ORDER_ALLOWED: 'false' }, assert.fail, undefined, assert.fail), /owner-confirmed/)
  await assert.rejects(run(env, (_, req) => {
    assert.equal(req.method, 'GET')
    return Response.json({ balance: 54 })
  }, undefined, assert.fail), /Insufficient/)
  const saved = [], rigs = []
  let images = 0
  const glb = 'https://assets.meshy.ai/result.glb'
  await run(env, async (url, opts) => {
    if (String(url).endsWith('/balance')) return Response.json({ balance: 55 })
    if (opts.method === 'POST') {
      const input = JSON.parse(opts.body)
      if (url.endsWith('/image-to-3d')) {
        assert.match(input.image_url, /^data:image[/]webp;base64,UklGR/)
        return Response.json({ result: 'image-' + ++images })
      }
      assert.ok(url.endsWith('/rigging'))
      rigs.push(input.input_task_id)
      return Response.json({ result: 'rig-' + rigs.length })
    }
    if (String(url) === glb) return new Response(Buffer.from('676c54460200000018000000040000004a534f4e7b7d2020', 'hex'))
    return Response.json({ status: 'SUCCEEDED', model_urls: { glb }, result: { basic_animations: { walking_glb_url: glb, running_glb_url: glb } } })
  }, async () => {}, async (id) => saved.push(id))
  assert.equal(images, 3)
  assert.deepEqual(rigs.sort(), ['image-1', 'image-2'])
  assert.deepEqual(saved.sort(), ['druid', 'druid-run', 'druid-walk', 'gate', 'legatus', 'legatus-run', 'legatus-walk'])
})
