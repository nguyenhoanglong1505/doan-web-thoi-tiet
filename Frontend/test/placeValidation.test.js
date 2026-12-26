import test from 'node:test'
import assert from 'node:assert/strict'
import { placeNameError } from '../src/placeValidation.js'

test('place names allow letters, spaces and Vietnamese accents', () => {
  assert.equal(placeNameError('Hà Nội', true), '')
  assert.equal(placeNameError('Việt Nam'), '')
  assert.equal(placeNameError('東京'), '')
  assert.equal(placeNameError('  ' , true), 'required')
  assert.equal(placeNameError(''), '')
})

test('place names reject numbers and symbols', () => {
  assert.equal(placeNameError('Hà @Nội'), 'letters')
  assert.equal(placeNameError('Việt Nam1'), 'letters')
  assert.equal(placeNameError('TP. Hồ Chí Minh'), 'letters')
})
