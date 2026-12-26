const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createDataCache } = require('../src/data-cache')

test('weather cache survives restart and returns saved data when provider is unavailable', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'weatherly-cache-test-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const first = createDataCache(directory)
  let calls = 0
  const loaded = await first.get('forecast:city', 60000, async () => { calls++; return { temperature: 28 } })
  assert.equal(loaded.value.temperature, 28)
  const restarted = createDataCache(directory)
  const fresh = await restarted.get('forecast:city', 60000, async () => { calls++; throw new Error('offline') })
  assert.equal(fresh.stale, false)
  assert.equal(calls, 1)
  const stale = await restarted.get('forecast:city', 0, async () => { throw new Error('offline') }, 60000)
  assert.equal(stale.stale, true)
  assert.equal(stale.value.temperature, 28)
})

test('concurrent requests share one provider load', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'weatherly-cache-test-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  const cache = createDataCache(directory)
  let calls = 0
  const load = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 20)); return { ok: true } }
  const results = await Promise.all([cache.get('air:city', 60000, load), cache.get('air:city', 60000, load)])
  assert.equal(calls, 1)
  assert.deepEqual(results[0].value, results[1].value)
})
