const express = require('express')
const path = require('node:path')
const { createDataCache } = require('./data-cache')

const minute = 60000
const day = 24 * 60 * minute
const cache = createDataCache(process.env.WEATHER_CACHE_DIR || path.join(__dirname, '..', '.data', 'weather-cache'))
const router = express.Router()

function coordinates(query) {
  if (query.latitude == null || query.longitude == null || query.latitude === '' || query.longitude === '') return null
  const latitude = Number(query.latitude), longitude = Number(query.longitude)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude: String(latitude), longitude: String(longitude) }
}

function jsonUrl(base, params) {
  const url = new URL(base)
  url.search = new URLSearchParams(params)
  return url
}

async function upstreamJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error('Weather provider returned ' + response.status)
  const data = await response.json()
  if (data.error) throw new Error(data.reason || 'Weather provider error')
  return data
}

function jsonRoute(name, ttl, build, maxStale) {
  router.get('/' + name, async (req, res) => {
    const url = build(req.query)
    if (!url) return res.status(400).json({ error: 'Tham số không hợp lệ.' })
    try {
      const entry = await cache.get(name + ':' + url, ttl, () => upstreamJson(url), maxStale)
      res.set('X-Weatherly-Saved-At', new Date(entry.savedAt).toISOString())
      res.set('X-Weatherly-Stale', String(entry.stale))
      res.json(entry.value)
    } catch {
      res.status(503).json({ error: 'Nguồn dữ liệu thời tiết tạm thời không khả dụng.' })
    }
  })
}

jsonRoute('forecast', 10 * minute, query => {
  const place = coordinates(query)
  return place && jsonUrl('https://api.open-meteo.com/v1/forecast', {
    ...place, timezone: 'auto', forecast_days: '7',
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,uv_index,visibility,dew_point_2m,cloud_cover',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max',
  })
}, day)

jsonRoute('air', 15 * minute, query => {
  const place = coordinates(query)
  return place && jsonUrl('https://air-quality-api.open-meteo.com/v1/air-quality', {
    ...place, timezone: 'auto', current: 'us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide',
  })
}, day)

jsonRoute('search', day, query => {
  const name = String(query.name || '').trim().slice(0, 100)
  if (name.length < 2) return null
  return jsonUrl('https://geocoding-api.open-meteo.com/v1/search', {
    name, count: '8', language: query.language === 'en' ? 'en' : 'vi', format: 'json',
  })
})

jsonRoute('history', day, query => {
  const place = coordinates(query)
  const start = String(query.start_date || ''), end = String(query.end_date || '')
  if (!place || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null
  return jsonUrl('https://archive-api.open-meteo.com/v1/archive', {
    ...place, start_date: start, end_date: end, timezone: 'auto',
    daily: 'temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum',
  })
})

jsonRoute('nowcast', 10 * minute, query => {
  const place = coordinates(query)
  return place && jsonUrl('https://api.open-meteo.com/v1/forecast', {
    ...place, timezone: 'auto', minutely_15: 'precipitation',
  })
}, day)

router.get('/location/reverse', async (req, res) => {
  const place = coordinates(req.query)
  if (!place) return res.status(400).json({ error: 'Tọa độ không hợp lệ.' })
  try {
    const url = jsonUrl('https://api.bigdatacloud.net/data/reverse-geocode-client', {
      ...place, localityLanguage: req.query.language === 'en' ? 'en' : 'vi',
    })
    res.set('Cache-Control', 'no-store').json(await upstreamJson(url))
  } catch { res.status(503).json({ error: 'Không tra được địa điểm.' }) }
})

router.get('/location/ip', async (req, res) => {
  // Local development shares the machine's public connection with the browser.
  const address = (req.socket.remoteAddress || '').replace(/^::ffff:/, '')
  const local = !address || address === '::1' || address === '127.0.0.1'
  try {
    const url = 'https://ipwho.is/' + (local ? '' : encodeURIComponent(address))
    res.set('Cache-Control', 'no-store').json(await upstreamJson(url))
  } catch { res.status(503).json({ error: 'Không định vị được theo IP.' }) }
})

const radarUrl = 'https://api.rainviewer.com/public/weather-maps.json'
router.get('/radar', async (_req, res) => {
  try {
    const entry = await cache.get('radar:' + radarUrl, 5 * minute, () => upstreamJson(radarUrl), 30 * minute)
    res.set('X-Weatherly-Saved-At', new Date(entry.savedAt).toISOString())
    res.set('X-Weatherly-Stale', String(entry.stale))
    res.json({ radar: { past: (entry.value.radar?.past || []).map(frame => ({ time: frame.time })) } })
  } catch { res.status(503).json({ error: 'Radar tạm thời không khả dụng.' }) }
})

async function tile(req, res, radar) {
  const z = Number(req.params.z), x = Number(req.params.x), y = Number(req.params.y)
  if (![z, x, y].every(Number.isInteger) || z < 0 || z > (radar ? 7 : 19) || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) {
    return res.status(400).end()
  }
  let url
  try {
    if (radar) {
      const manifest = await cache.get('radar:' + radarUrl, 5 * minute, () => upstreamJson(radarUrl), 30 * minute)
      const frame = (manifest.value.radar?.past || []).find(item => String(item.time) === req.params.time)
      if (!frame) return res.status(404).end()
      url = manifest.value.host + frame.path + '/256/' + z + '/' + x + '/' + y + '/2/1_1.png'
    } else {
      url = 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png'
    }
    const defaultTtl = radar ? 10 * minute : 7 * day
    const entry = await cache.get('tile:' + url, defaultTtl, async () => {
      const headers = { 'User-Agent': 'Weatherly/1.0' }
      if (req.get('referer')) headers.Referer = req.get('referer')
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
      if (!response.ok) throw new Error('Tile unavailable')
      const control = response.headers.get('cache-control') || ''
      const maxAge = control.match(/(?:^|,)\s*max-age=(\d+)/i)
      const expires = Date.parse(response.headers.get('expires') || '')
      const maxAgeMs = /no-cache|no-store/i.test(control) ? 0 : maxAge ? Number(maxAge[1]) * 1000 : Number.isFinite(expires) ? Math.max(0, expires - Date.now()) : defaultTtl
      return { body: Buffer.from(await response.arrayBuffer()).toString('base64'), type: response.headers.get('content-type') || 'image/png', maxAgeMs, noStore: /no-store/i.test(control) }
    }, radar ? 30 * minute : 30 * day)
    const remaining = Math.max(0, Math.floor((entry.value.maxAgeMs - (Date.now() - entry.savedAt)) / 1000))
    res.set('Cache-Control', entry.value.noStore ? 'no-store' : 'public, max-age=' + remaining)
    res.type(entry.value.type).send(Buffer.from(entry.value.body, 'base64'))
  } catch { res.status(503).end() }
}
router.get('/tiles/base/:z/:x/:y', (req, res) => tile(req, res, false))
router.get('/tiles/radar/:time/:z/:x/:y', (req, res) => tile(req, res, true))

router.get('/font.css', async (req, res) => {
  const agent = req.get('user-agent') || ''
  try {
    const entry = await cache.get('font-css:' + agent, 30 * day, async () => {
      const response = await fetch('https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap', {
        headers: { 'User-Agent': agent }, signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error('Font unavailable')
      const css = await response.text()
      return css.replace(/https:\/\/fonts\.gstatic\.com\/[^)"'\s]+/g, url =>
        '/api/data/font-file/' + Buffer.from(new URL(url).pathname).toString('base64url'))
    })
    res.type('text/css').send(entry.value)
  } catch { res.status(503).end() }
})
router.get('/font-file/:id', async (req, res) => {
  try {
    const pathname = Buffer.from(req.params.id, 'base64url').toString('utf8')
    if (!/^\/[a-zA-Z0-9/_-]+\.(woff2?|ttf)$/.test(pathname)) return res.status(404).end()
    const entry = await cache.get('font:' + pathname, 30 * day, async () => {
      const response = await fetch('https://fonts.gstatic.com' + pathname, { signal: AbortSignal.timeout(15000) })
      if (!response.ok) throw new Error('Font unavailable')
      return { body: Buffer.from(await response.arrayBuffer()).toString('base64'), type: response.headers.get('content-type') || 'font/woff2' }
    })
    res.set('Cache-Control', 'public, max-age=2592000').type(entry.value.type).send(Buffer.from(entry.value.body, 'base64'))
  } catch { res.status(503).end() }
})

module.exports = router
