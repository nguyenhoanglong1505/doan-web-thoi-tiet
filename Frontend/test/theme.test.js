import test from 'node:test'
import assert from 'node:assert/strict'
import { greeting, resolveTheme } from '../src/theme.js'

test('automatic appearance changes at local day boundaries', () => {
  assert.equal(resolveTheme('auto', 4), 'dark')
  assert.equal(resolveTheme('auto', 5), 'light')
  assert.equal(resolveTheme('auto', 17), 'light')
  assert.equal(resolveTheme('auto', 18), 'dark')
})

test('manual appearance remains fixed', () => {
  assert.equal(resolveTheme('light', 22), 'light')
  assert.equal(resolveTheme('dark', 9), 'dark')
})

test('greetings follow the local time', () => {
  assert.equal(greeting(8, 'vi'), 'Chào buổi sáng')
  assert.equal(greeting(12, 'vi'), 'Chào buổi trưa')
  assert.equal(greeting(15, 'vi'), 'Chào buổi chiều')
  assert.equal(greeting(20, 'en'), 'Good evening')
})
