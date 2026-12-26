import test from 'node:test'
import assert from 'node:assert/strict'
import { aqiLevel, alertsFor, condition, forecastAtLocalTime, hourlyFromNow, isDaylightAt, rain, recommendations, temperature, wind } from '../src/weather.js'
import { demoWeather } from '../src/demo.js'

test('weather conditions choose day and night scenes', () => {
  assert.equal(condition(0, true).scene, 'sun')
  assert.equal(condition(0, false).scene, 'night')
  assert.equal(condition(2, true, 'en').label, 'Partly cloudy')
  assert.equal(condition(95).scene, 'storm')
})

test('unit conversions handle missing data', () => {
  assert.equal(temperature(0, 'F'), '32°')
  assert.equal(temperature(null, 'C'), '—')
  assert.equal(wind(16.0934, 'F'), '10 mph')
  assert.equal(rain(25.4, 'F'), '1.00 in')
})

test('daylight follows the local sunrise and sunset for each date', () => {
  const daily = { time: ['2026-12-23'], sunrise: ['2026-12-23T06:07'], sunset: ['2026-12-23T17:37'] }
  assert.equal(isDaylightAt('2026-12-23T03:00', daily), false)
  assert.equal(isDaylightAt('2026-12-23T06:00', daily), false)
  assert.equal(isDaylightAt('2026-12-23T07:00', daily), true)
  assert.equal(isDaylightAt('2026-12-23T18:00', daily), false)
  assert.equal(condition(2, false).icon, 'moonCloud')
})

test('US AQI labels follow category boundaries', () => {
  assert.equal(aqiLevel(50).color, 'good')
  assert.equal(aqiLevel(129).color, 'sensitive')
  assert.equal(aqiLevel(151).color, 'unhealthy')
  assert.equal(aqiLevel(null).color, 'unknown')
})

test('planner uses the same local hourly interval as the forecast strip', () => {
  const hourly = {
    time: ['2026-12-23T22:00', '2026-12-23T23:00', '2026-12-24T00:00'],
    temperature_2m: [29, 24, 26],
    precipitation_probability: [4, 59, 12],
    precipitation: [0, 2, 0.1],
  }
  const weather = { current: { time: '2026-12-23T22:15' }, hourly }
  const planned = forecastAtLocalTime(hourly, '2026-12-23', '22:15')
  assert.deepEqual(planned, hourlyFromNow(weather)[0])
  assert.equal(planned.temperature_2m, 29)
  assert.equal(planned.precipitation_probability, 4)
  assert.equal(forecastAtLocalTime(hourly, '2026-12-24', '00:15').temperature_2m, 26)
  assert.equal(forecastAtLocalTime(hourly, '2026-12-25', '00:15'), null)
})

test('demo provides a full forecast and hourly slice', () => {
  const weather = demoWeather()
  assert.equal(weather.daily.time.length, 7)
  assert.equal(hourlyFromNow(weather).length, 24)
  assert.equal(recommendations(weather, null).length, 3)
})

test('nighttime recommendations avoid sunscreen and conflicting outdoor advice', () => {
  const weather = demoWeather()
  weather.current.is_day = 0
  weather.current.apparent_temperature = 33
  const tips = recommendations(weather, { us_aqi: 129 })
  assert.equal(tips.some(tip => tip.includes('Dùng kem chống nắng')), false)
  assert.equal(tips.some(tip => tip.includes('Có thể lên kế hoạch')), false)
  assert.match(tips[0], /Hạn chế ra ngoài/)
})

test('threshold alerts and English translations', () => {
  const weather = demoWeather()
  weather.current.temperature_2m = 39
  weather.current.wind_gusts_10m = 60
  assert.equal(alertsFor(weather, null).length, 2)
  assert.match(alertsFor(weather, null, 'en')[0], /Strong winds/)
})

test('weather alert rules can be disabled independently', () => {
  const weather = demoWeather()
  weather.current.wind_gusts_10m = 60
  assert.equal(alertsFor(weather, { us_aqi: 180 }).length, 2)
  assert.equal(alertsFor(weather, { us_aqi: 180 }, 'vi', { wind: false }).length, 1)
  assert.equal(alertsFor(weather, { us_aqi: 180 }, 'vi', { wind: false, air: false }).length, 0)
})
