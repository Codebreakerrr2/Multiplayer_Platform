import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weatherMode } from '../client/weatherMode'

test('Valley stays dry through wave four and storms only in wave five', () => {
  for (const wave of [undefined, 1, 2, 3, 4]) assert.equal(weatherMode(wave, false, 5), 'dry')
  assert.equal(weatherMode(5, false, 5), 'storm')
  assert.equal(weatherMode(5, true, 5), 'dry')
})

test('Frostwacht only gets snow even while the camera catches up or in endless waves', () => {
  assert.equal(weatherMode(5, false, -260), 'snow')
  for (const wave of [6, 7, 40]) {
    assert.equal(weatherMode(wave, false, 5), 'snow')
    assert.equal(weatherMode(wave, false, -260), 'snow')
  }
  assert.equal(weatherMode(1, false, 5), 'dry')
})
