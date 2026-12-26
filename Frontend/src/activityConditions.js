import { hourlyFromNow, isDaylightAt } from './weather.js'

// Advisory estimates based on the available local weather and US AQI.
export function activityConditions(weather, air) {
  const c = weather?.current || {}
  const h = hourlyFromNow(weather)[0] || {}
  const night = c.is_day == null ? !isDaylightAt(c.time, weather?.daily) : !c.is_day
  const aqi = air?.us_aqi
  const rain = h.precipitation_probability
  const heat = c.apparent_temperature
  const wind = c.wind_speed_10m
  const gust = c.wind_gusts_10m
  const storm = c.weather_code >= 95
  const airRisk = aqi == null ? 1 : aqi >= 151 ? 2 : aqi >= 101 ? 1 : 0
  const nightRisk = night ? 1 : 0
  const rainRisk = rain == null ? 1 : rain >= 70 ? 2 : rain >= 40 ? 1 : 0
  const heatRisk = heat == null ? 1 : heat >= 40 ? 2 : heat >= 35 ? 1 : 0
  return [
    ['run', Math.max(airRisk, nightRisk, rainRisk, heatRisk, storm ? 2 : 0)],
    ['cycle', Math.max(airRisk, nightRisk, rainRisk, heatRisk, wind >= 35 ? 2 : wind >= 25 ? 1 : 0, storm ? 2 : 0)],
    ['drive', Math.max(nightRisk, h.visibility != null && h.visibility < 1000 ? 2 : h.visibility != null && h.visibility < 2000 ? 1 : 0, storm ? 2 : 0)],
    ['dry', Math.max(nightRisk, rainRisk, storm ? 2 : 0)],
    ['camp', Math.max(airRisk, nightRisk, rainRisk, heatRisk, gust >= 40 ? 2 : gust >= 25 ? 1 : 0, storm ? 2 : 0)],
  ]
}
