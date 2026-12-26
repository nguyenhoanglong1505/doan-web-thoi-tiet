import { dataRequest } from './api.js'

export const cities = [
  ['Hà Nội', 21.0285, 105.8542, 'Việt Nam', 'Asia/Ho_Chi_Minh'],
  ['Đà Nẵng', 16.0544, 108.2022, 'Việt Nam', 'Asia/Ho_Chi_Minh'],
  ['TP. Hồ Chí Minh', 10.8231, 106.6297, 'Việt Nam', 'Asia/Ho_Chi_Minh'],
  ['Đà Lạt', 11.9404, 108.4583, 'Việt Nam', 'Asia/Ho_Chi_Minh'],
  ['Nha Trang', 12.2388, 109.1967, 'Việt Nam', 'Asia/Ho_Chi_Minh'],
  ['Huế', 16.4637, 107.5909, 'Việt Nam', 'Asia/Ho_Chi_Minh'],
  ['Hải Phòng', 20.8449, 106.6881, 'Việt Nam', 'Asia/Ho_Chi_Minh'],
  ['Tokyo', 35.6762, 139.6503, 'Nhật Bản', 'Asia/Tokyo'],
  ['Singapore', 1.3521, 103.8198, 'Singapore', 'Asia/Singapore'],
  ['Seoul', 37.5665, 126.978, 'Hàn Quốc', 'Asia/Seoul'],
].map(([name, latitude, longitude, country, timezone]) => ({
  name, latitude, longitude, country, timezone, id: String(latitude) + ',' + String(longitude),
}))

export function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem('weatherly:' + key)) ?? fallback }
  catch { return fallback }
}

export function writeLocal(key, value) {
  try { localStorage.setItem('weatherly:' + key, JSON.stringify(value)) } catch { /* storage unavailable */ }
}

export async function searchCities(query, language, signal) {
  const data = await dataRequest('search', { name: query, language }, signal)
  return (data.results || []).map(city => ({ ...city, id: String(city.latitude) + ',' + String(city.longitude) }))
}

export async function getWeather(city, signal) {
  const data = await dataRequest('forecast', { latitude: city.latitude, longitude: city.longitude }, signal)
  if (!data.current || !data.daily || !data.hourly) throw new Error('Invalid weather data')
  return data
}

export async function getAir(city, signal) {
  return (await dataRequest('air', { latitude: city.latitude, longitude: city.longitude }, signal)).current
}

export function condition(code, day = true, language = 'vi') {
  const en = language === 'en'
  if (code === 0) return { label: en ? 'Clear sky' : 'Trời quang', scene: day ? 'sun' : 'night', icon: day ? 'sun' : 'moon' }
  if (code <= 2) return { label: en ? 'Partly cloudy' : 'Ít mây', scene: day ? 'partly' : 'night', icon: day ? 'partly' : 'moonCloud' }
  if (code === 3 || code === 45 || code === 48) return { label: code === 3 ? (en ? 'Overcast' : 'Nhiều mây') : (en ? 'Fog' : 'Sương mù'), scene: 'cloud', icon: 'cloud' }
  if (code >= 95) return { label: en ? 'Thunderstorm' : 'Dông', scene: 'storm', icon: 'storm' }
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return { label: en ? 'Snow' : 'Tuyết', scene: 'cloud', icon: 'snow' }
  return { label: en ? 'Rain' : 'Có mưa', scene: 'storm', icon: 'rain' }
}

export function temperature(value, unit) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  return Math.round(unit === 'F' ? Number(value) * 9 / 5 + 32 : Number(value)) + '°'
}

export function wind(value, unit) {
  if (value == null) return '—'
  return Math.round(unit === 'F' ? value / 1.60934 : value) + (unit === 'F' ? ' mph' : ' km/h')
}

export function rain(value, unit) {
  if (value == null) return '—'
  return (unit === 'F' ? (value / 25.4).toFixed(2) : Number(value).toFixed(1)) + (unit === 'F' ? ' in' : ' mm')
}

export function localDate(value, language, options) {
  if (!value) return '—'
  const date = new Date(value.slice(0, 10) + 'T12:00:00Z')
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'vi-VN', { timeZone: 'UTC', ...options }).format(date)
}

export function hour(value) { return value?.slice(11, 16) || '—' }

export function isDaylightAt(time, daily) {
  if (!time) return false
  const i = daily?.time?.indexOf(time.slice(0, 10)) ?? -1
  const sunrise = daily?.sunrise?.[i], sunset = daily?.sunset?.[i]
  if (sunrise && sunset) return time >= sunrise && time < sunset
  const clock = hour(time)
  return clock >= '06:00' && clock < '18:00'
}

export function aqiLevel(value, language = 'vi') {
  if (value == null || !Number.isFinite(Number(value)) || value < 0) return { label: '—', color: 'unknown' }
  const levels = [
    [50, 'Tốt', 'Good', 'good'],
    [100, 'Trung bình', 'Moderate', 'moderate'],
    [150, 'Nhạy cảm', 'Unhealthy for sensitive groups', 'sensitive'],
    [200, 'Kém', 'Unhealthy', 'unhealthy'],
    [300, 'Rất kém', 'Very unhealthy', 'very-unhealthy'],
    [Infinity, 'Nguy hại', 'Hazardous', 'hazardous'],
  ]
  const [, vi, en, color] = levels.find(([limit]) => Math.round(value) <= limit)
  return { label: language === 'en' ? en : vi, color }
}

export function hourlyFromNow(weather) {
  if (!weather) return []
  const start = Math.max(0, weather.hourly.time.findIndex(time => time >= weather.current.time.slice(0, 13) + ':00'))
  return weather.hourly.time.slice(start, start + 24).map((time, offset) => {
    const index = start + offset
    return { time, ...Object.fromEntries(Object.entries(weather.hourly).filter(([key]) => key !== 'time').map(([key, values]) => [key, values[index]])) }
  })
}

// Open-Meteo returns local wall-clock timestamps when timezone=auto.
// Match the containing hour directly, without interpreting the input as UTC.
export function forecastAtLocalTime(hourly, date, time) {
  if (!hourly?.time || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
  const target = date + 'T' + time.slice(0, 2) + ':00'
  const index = hourly.time.indexOf(target)
  if (index < 0) return null
  return { time: target, ...Object.fromEntries(Object.entries(hourly)
    .filter(([key]) => key !== 'time').map(([key, values]) => [key, values?.[index] ?? null])) }
}

const english = {
  'Gió mạnh, hạn chế ra ngoài khi có gió giật.': 'Strong winds. Take care outdoors during gusts.',
  'Nắng nóng gay gắt, uống đủ nước và tránh nắng trực tiếp.': 'Extreme heat. Stay hydrated and avoid direct sun.',
  'Có khả năng mưa rất lớn, lưu ý ngập úng.': 'Heavy rain is possible. Watch for flooding.',
  'Có dông, tìm nơi trú an toàn.': 'Thunderstorms are possible. Seek shelter.',
  'Trời rất lạnh, giữ ấm khi ra ngoài.': 'Very cold conditions. Dress warmly outdoors.',
  'Tầm nhìn thấp, chú ý khi di chuyển.': 'Low visibility. Take care when traveling.',
  'Chất lượng không khí kém, hạn chế vận động ngoài trời.': 'Poor air quality. Limit outdoor exercise.',
  'Mang theo ô hoặc áo mưa khi ra ngoài.': 'Bring an umbrella or raincoat.',
  'Có thể lên kế hoạch cho các hoạt động ngoài trời.': 'Outdoor activities may be suitable.',
  'Dùng kem chống nắng và uống đủ nước.': 'Use sunscreen and stay hydrated.',
  'Chọn trang phục phù hợp với nhiệt độ cảm nhận.': 'Dress for the feels-like temperature.',
  'Ưu tiên vận động trong nhà khi không khí kém.': 'Consider indoor exercise when air quality is poor.',
  'Theo dõi gió và mưa trước khi đi xa.': 'Check wind and rain before traveling.',
  'Hạn chế ra ngoài khi không khí kém, cân nhắc đeo khẩu trang phù hợp.': 'Limit time outdoors when air quality is poor and consider a well-fitting mask.',
  'Uống đủ nước khi trời nóng.': 'Stay hydrated in hot weather.',
  'Chuẩn bị kem chống nắng cho ngày mai.': 'Prepare sunscreen for tomorrow.',
  'Chỉ số UV rất cao, hạn chế nắng trực tiếp.': 'UV is very high. Limit direct sun exposure.',
}

export function alertsFor(weather, air, language = 'vi', rules = {}) {
  if (!weather) return []
  const c = weather.current
  const h = hourlyFromNow(weather)[0] || {}
  const alerts = []
  if (rules.wind !== false && (c.wind_speed_10m >= 38 || c.wind_gusts_10m >= 55)) alerts.push('Gió mạnh, hạn chế ra ngoài khi có gió giật.')
  if (c.temperature_2m >= 37 || c.apparent_temperature >= 41) alerts.push('Nắng nóng gay gắt, uống đủ nước và tránh nắng trực tiếp.')
  if (rules.rain !== false && h.precipitation_probability >= 80 && h.precipitation >= 15) alerts.push('Có khả năng mưa rất lớn, lưu ý ngập úng.')
  if (rules.uv !== false && c.is_day && h.uv_index >= 8) alerts.push('Chỉ số UV rất cao, hạn chế nắng trực tiếp.')
  if (c.weather_code >= 95) alerts.push('Có dông, tìm nơi trú an toàn.')
  if (c.temperature_2m <= 10) alerts.push('Trời rất lạnh, giữ ấm khi ra ngoài.')
  if (h.visibility != null && h.visibility < 1000) alerts.push('Tầm nhìn thấp, chú ý khi di chuyển.')
  if (rules.air !== false && air?.us_aqi > 150) alerts.push('Chất lượng không khí kém, hạn chế vận động ngoài trời.')
  return language === 'en' ? alerts.map(a => english[a] || a) : alerts
}

export function recommendations(weather, air, language = 'vi') {
  if (!weather) return []
  const c = weather.current
  const h = hourlyFromNow(weather)[0] || {}
  const poorAir = air?.us_aqi > 100
  const daylight = !!c.is_day
  const tips = [
    poorAir ? 'Hạn chế ra ngoài khi không khí kém, cân nhắc đeo khẩu trang phù hợp.'
      : h.precipitation_probability >= 50 ? 'Mang theo ô hoặc áo mưa khi ra ngoài.'
      : air?.us_aqi != null && daylight ? 'Có thể lên kế hoạch cho các hoạt động ngoài trời.'
      : 'Theo dõi gió và mưa trước khi đi xa.',
    daylight && h.uv_index >= 3 ? 'Dùng kem chống nắng và uống đủ nước.'
      : c.apparent_temperature >= 32 ? 'Uống đủ nước khi trời nóng.'
      : 'Chọn trang phục phù hợp với nhiệt độ cảm nhận.',
    poorAir ? 'Ưu tiên vận động trong nhà khi không khí kém.'
      : h.precipitation_probability >= 50 ? 'Mang theo ô hoặc áo mưa khi ra ngoài.'
      : 'Theo dõi gió và mưa trước khi đi xa.',
  ]
  if (tips[0] === tips[2]) tips[2] = !daylight && (weather.daily?.uv_index_max?.[1] ?? 0) >= 3
    ? 'Chuẩn bị kem chống nắng cho ngày mai.' : 'Chọn trang phục phù hợp với nhiệt độ cảm nhận.'
  return language === 'en' ? tips.map(t => english[t] || t) : tips
}

