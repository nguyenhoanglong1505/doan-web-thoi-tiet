export async function dataRequest(path, params, signal) {
  const query = params ? '?' + new URLSearchParams(params) : ''
  const response = await fetch('/api/data/' + path + query, { signal })
  if (!response.ok) throw new Error('Weather data unavailable')
  const value = await response.json()
  if (value && !Array.isArray(value)) {
    value._cache = {
      savedAt: response.headers.get('X-Weatherly-Saved-At'),
      stale: response.headers.get('X-Weatherly-Stale') === 'true',
    }
  }
  return value
}
