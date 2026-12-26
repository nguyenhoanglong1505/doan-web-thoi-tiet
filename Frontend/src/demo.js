export function demoWeather() {
  const now = new Date()
  const local = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 16)
  const date = local.slice(0, 10)
  const day = n => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
  const daily = {
    time: Array.from({ length: 7 }, (_, i) => day(i)),
    weather_code: [2, 0, 3, 61, 2, 1, 0],
    temperature_2m_max: [30, 31, 29, 28, 30, 31, 30],
    temperature_2m_min: [23, 24, 22, 22, 23, 24, 23],
    precipitation_probability_max: [20, 10, 35, 80, 25, 15, 10],
    precipitation_sum: [0.3, 0, 1, 8, 0.5, 0, 0],
    wind_speed_10m_max: [14, 12, 17, 20, 15, 11, 12],
    uv_index_max: [7, 8, 5, 3, 6, 7, 8],
    sunrise: Array.from({ length: 7 }, (_, i) => day(i) + 'T06:10'),
    sunset: Array.from({ length: 7 }, (_, i) => day(i) + 'T17:45'),
  }
  const hourly = { time: [], temperature_2m: [], relative_humidity_2m: [], precipitation_probability: [], precipitation: [], weather_code: [], wind_speed_10m: [], uv_index: [], visibility: [], dew_point_2m: [], cloud_cover: [] }
  for (let i = 0; i < 168; i++) {
    const h = i % 24
    hourly.time.push(day(Math.floor(i / 24)) + 'T' + String(h).padStart(2, '0') + ':00')
    hourly.temperature_2m.push(Math.round(26 + 4 * Math.sin((h - 8) * Math.PI / 12)))
    hourly.relative_humidity_2m.push(72)
    hourly.precipitation_probability.push(20)
    hourly.precipitation.push(0.2)
    hourly.weather_code.push(daily.weather_code[Math.floor(i / 24)])
    hourly.wind_speed_10m.push(12)
    hourly.uv_index.push(h >= 7 && h <= 17 ? Math.max(0, 7 - Math.abs(12 - h)) : 0)
    hourly.visibility.push(10000)
    hourly.dew_point_2m.push(22)
    hourly.cloud_cover.push(24)
  }
  return { current: { time: local, temperature_2m: 28, apparent_temperature: 30, relative_humidity_2m: 72, is_day: local.slice(11, 16) >= '06:10' && local.slice(11, 16) < '17:45' ? 1 : 0, weather_code: 2, wind_speed_10m: 12, wind_gusts_10m: 18, wind_direction_10m: 135, pressure_msl: 1012, precipitation: 0.2 }, daily, hourly, timezone: 'Asia/Ho_Chi_Minh' }
}
