import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from './client.mjs'

const read = { MESHY_API_KEY: 'test-token', MODE: 'check', GITHUB_EVENT_NAME: 'push' }
const order = {
  ...read, MODE: 'wolf', ORDER_ALLOWED: 'true', GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_ACTOR: 'owner', GITHUB_REPOSITORY_OWNER: 'owner',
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
    return calls.length === 1 ? new Response(null, {status: 404}) : Response.json({balance: 1})
  })
  assert.deepEqual(calls, ['GET /openapi/v2/balance', 'GET /openapi/v1/balance'])
})

test('missing secret, malformed balance and rejected credentials fail safely', async () => {
  await assert.rejects(run({}, assert.fail), /Missing MESHY/)
  await assert.rejects(run(read, () => Response.json({})), /Unexpected balance/)
  await assert.rejects(run(read, () => new Response('private', { status: 401 })),
    { message: 'Meshy API returned HTTP 401' })
})

test('push, unconfirmed, non-owner, other branch and rerun cannot place orders', async () => {
  for (const change of [
    {GITHUB_EVENT_NAME: 'push'}, {ORDER_ALLOWED: 'false'}, {GITHUB_ACTOR: 'other'},
    {GITHUB_REF: 'refs/heads/topic'}, {GITHUB_RUN_ATTEMPT: '2'}, {MODE: 'unknown'},
  ]) await assert.rejects(run({...order, ...change}, assert.fail), /owner-confirmed/)
})

test('one order, polling, then a separate download without credentials', async () => {
  const methods = []
  const glb = Buffer.from('676c54460200000018000000040000004a534f4e7b7d2020', 'hex')
  const result = await run(order, async (url, opts) => {
    methods.push(opts.method ?? 'GET')
    if (methods.length === 1) {
      assert.equal(url, 'https://api.meshy.ai/openapi/v2/text-to-3d')
      assert.deepEqual(JSON.parse(opts.body).target_formats, ['glb'])
      return Response.json({id: 'task-1', status: 'PENDING'})
    }
    if (methods.length === 2) {
      assert.equal(url, 'https://api.meshy.ai/openapi/v2/tasks/task-1')
      return Response.json({status: 'SUCCEEDED', output: {model_urls: {glb: 'https://assets.meshy.ai/model.glb'}}})
    }
    assert.equal(opts.headers, undefined)
    assert.equal(opts.redirect, 'error')
    return new Response(glb)
  }, async () => {})
  assert.deepEqual(methods, ['POST', 'GET', 'GET'])
  assert.deepEqual(result, glb)
})

test('never retries a failed order', async () => {
  let count = 0
  await assert.rejects(run(order, () => {
    count++
    return new Response(null, {status: 503})
  }), /HTTP 503/)
  assert.equal(count, 1)
})
