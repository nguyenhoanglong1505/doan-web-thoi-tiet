import test from 'node:test'
import assert from 'node:assert/strict'
import { activityConditions } from '../src/activityConditions.js'
import { demoWeather } from '../src/demo.js'

test('night and sensitive air quality trigger activity cautions', () => {
  const weather = demoWeather()
  weather.current.is_day = 0
  weather.current.weather_code = 0
  weather.current.apparent_temperature = 28
  const levels = Object.fromEntries(activityConditions(weather, { us_aqi: 129 }))
  assert.equal(levels.run, 1)
  assert.equal(levels.cycle, 1)
  assert.equal(levels.dry, 1)
})

test('high air pollution limits outdoor exercise', () => {
  const weather = demoWeather()
  weather.current.is_day = 1
  const levels = Object.fromEntries(activityConditions(weather, { us_aqi: 180 }))
  assert.equal(levels.run, 2)
  assert.equal(levels.cycle, 2)
})
