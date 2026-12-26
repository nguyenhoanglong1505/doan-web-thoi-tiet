import test from 'node:test'
import assert from 'node:assert/strict'
import { initialLocation, ipCity, reverseGeocode } from '../src/initialLocation.js'

test('granted GPS takes priority over IP', async () => {
  const result = await initialLocation({
    permissions: { query: async () => ({ state: 'granted' }) },
    geolocation: { getCurrentPosition: success => success({ coords: { latitude: 10, longitude: 106 } }) },
    fetchLocation: () => { throw new Error('IP should not be called') },
    signal: new AbortController().signal, language: 'vi',
  })
  assert.equal(result.locationSource, 'gps')
  assert.equal(result.latitude, 10)
})

test('denied GPS uses approximate IP without prompting', async () => {
  let prompted = false
  const result = await initialLocation({
    permissions: { query: async () => ({ state: 'denied' }) },
    geolocation: { getCurrentPosition: () => { prompted = true } },
    fetchLocation: async () => ({ ok: true, json: async () => ({ success: true, city: 'Hồ Chí Minh', latitude: 10, longitude: 106 }) }),
    signal: new AbortController().signal,
  })
  assert.equal(prompted, false)
  assert.equal(result.locationSource, 'ip')
})

test('unavailable IP location falls back to the app default', async () => {
  assert.equal(ipCity({ success: true, latitude: null, longitude: 106 }), null)
  const result = await initialLocation({
    fetchLocation: async () => { throw new Error('offline') },
    signal: new AbortController().signal,
  })
  assert.equal(result, null)
})

test('device reverse geocoding uses the locality and city without duplicates', async () => {
  const position = { coords: { latitude: 10, longitude: 106 } }
  const named = await reverseGeocode(position, 'vi', async url => {
    const request = new URL(url, 'http://localhost')
    assert.equal(request.pathname, '/api/data/location/reverse')
    assert.equal(request.searchParams.get('latitude'), '10')
    return { ok: true, json: async () => ({ lookupSource: 'reverseGeocoding', locality: 'Phường A', city: 'TP. Hồ Chí Minh', countryName: 'Việt Nam' }) }
  })
  assert.equal(named.name, 'Phường A, TP. Hồ Chí Minh')
  assert.equal(named.country, 'Việt Nam')
  const fallback = await reverseGeocode(position, 'vi', async () => ({ ok: true, json: async () => ({ lookupSource: 'ipGeolocation', city: 'Other city' }) }))
  assert.equal(fallback.name, 'Vị trí của tôi')
})
