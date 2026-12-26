function locationCity(latitude, longitude, name, country, timezone, source) {
  return { id: latitude + ',' + longitude, latitude, longitude, name, country, timezone, locationSource: source }
}

export function gpsCity(position, language = 'vi') {
  const { latitude, longitude } = position.coords
  return locationCity(latitude, longitude, language === 'en' ? 'My location' : 'Vị trí của tôi', '', '', 'gps')
}

// Call only with a fresh position supplied by this device's geolocation API.
export async function reverseGeocode(position, language = 'vi', fetchLocation = fetch, signal) {
  const fallback = gpsCity(position, language)
  const { latitude, longitude } = position.coords
  const url = '/api/data/location/reverse?' + new URLSearchParams({ latitude, longitude, language })
  const timeout = AbortSignal.timeout(5000)
  try {
    const response = await fetchLocation(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
    if (!response.ok) return fallback
    const data = await response.json()
    if (data.lookupSource && data.lookupSource !== 'reverseGeocoding') return fallback
    const district = data.localityInfo?.administrative?.find(item =>
      /\b(district|county)\b|quận|huyện|thị xã/iu.test(item.description || ''))?.name
    const parts = [...new Set([data.locality, district, data.city || data.principalSubdivision].filter(Boolean))]
    if (!parts.length) return fallback
    return { ...fallback, name: parts.join(', '), country: data.countryName || '' }
  } catch { return fallback }
}

export function ipCity(data) {
  if (!data?.success || !Number.isFinite(data.latitude) || !Number.isFinite(data.longitude) ||
    Math.abs(data.latitude) > 90 || Math.abs(data.longitude) > 180) return null
  return locationCity(data.latitude, data.longitude, data.city || data.country || 'IP', data.country || '', data.timezone?.id || '', 'ip')
}

export async function initialLocation({ permissions, geolocation, fetchLocation, signal, language }) {
  try {
    const permission = await permissions?.query({ name: 'geolocation' })
    if (permission?.state === 'granted' && geolocation && !signal.aborted) {
      const position = await new Promise(resolve => {
        const abort = () => resolve(null)
        signal.addEventListener('abort', abort, { once: true })
        const finish = value => { signal.removeEventListener('abort', abort); resolve(value) }
        geolocation.getCurrentPosition(finish, () => finish(null), { timeout: 5000, maximumAge: 60000 })
      })
      if (position && !signal.aborted) return await reverseGeocode(position, language, fetchLocation, signal)
    }
  } catch { /* Continue to IP lookup when permission or GPS is unavailable. */ }
  if (signal.aborted) return null
  try {
    const response = await fetchLocation('/api/data/location/ip', { signal })
    if (!response.ok) return null
    return ipCity(await response.json())
  } catch { return null }
}
