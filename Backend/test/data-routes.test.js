const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const express = require('express')

function request(port, pathname) {
  return new Promise((resolve, reject) => {
    http.get({ hostname: '127.0.0.1', port, path: pathname }, res => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', chunk => { body += chunk })
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }))
    }).on('error', reject)
  })
}

test('forecast and search are served through the backend cache', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'weatherly-routes-test-'))
  t.after(() => fs.rm(directory, { recursive: true, force: true }))
  process.env.WEATHER_CACHE_DIR = directory
  let calls = 0
  const urls = []
  t.mock.method(globalThis, 'fetch', async url => {
    calls++
    urls.push(String(url))
    if (String(url).includes('tile.openstreetmap.org')) return new Response(Buffer.from('tile'), { headers: { 'content-type': 'image/png' } })
    if (String(url).includes('bigdatacloud.net')) return Response.json({ locality: 'Hà Nội' })
    if (String(url).includes('ipwho.is')) return Response.json({ success: true, latitude: 21, longitude: 105 })
    return Response.json(String(url).includes('geocoding') ? { results: [{ name: 'Hà Nội' }] } : { current: { temperature_2m: 28 } })
  })
  const app = express()
  app.use('/api/data', require('../src/data-routes'))
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  t.after(() => new Promise(resolve => server.close(resolve)))
  const port = server.address().port
  const first = await request(port, '/api/data/forecast?latitude=21&longitude=105')
  const second = await request(port, '/api/data/forecast?latitude=21&longitude=105')
  const search = await request(port, '/api/data/search?name=Hanoi&language=vi')
  assert.equal(first.status, 200)
  assert.equal(second.status, 200)
  assert.equal(second.headers['x-weatherly-stale'], 'false')
  assert.equal(JSON.parse(search.body).results[0].name, 'Hà Nội')
  assert.equal(calls, 2)
  const reverse = await request(port, '/api/data/location/reverse?latitude=21&longitude=105&language=vi')
  const ip = await request(port, '/api/data/location/ip')
  const tile = await request(port, '/api/data/tiles/base/3/2/3')
  assert.equal(JSON.parse(reverse.body).locality, 'Hà Nội')
  assert.equal(JSON.parse(ip.body).success, true)
  assert.equal(tile.status, 200)
  assert.ok(urls.some(url => url.includes('tile.openstreetmap.org/3/2/3.png')))
  assert.equal((await request(port, '/api/data/location/reverse?latitude=999&longitude=105')).status, 400)
})
