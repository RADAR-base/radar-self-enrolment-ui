// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectedDeviceId, devicesConnectedWith, isConnected } from './devices.ts'

test('?success= values become device ids', () => {
  assert.equal(connectedDeviceId('FitBit'), 'fitbit')
  assert.equal(connectedDeviceId('GoogleHealth'), 'google_health')
  assert.equal(connectedDeviceId('armt'), 'radar_armt')
  assert.equal(connectedDeviceId('apple_health'), 'apple_health')
})

test('logging in to the aRMT app connects Apple Health too, when the study offers both', () => {
  assert.deepEqual(devicesConnectedWith('radar_armt', ['radar_armt', 'apple_health', 'fitbit']), ['radar_armt', 'apple_health'])
  assert.deepEqual(devicesConnectedWith('apple_health', ['apple_health', 'radar_armt']), ['radar_armt', 'apple_health'])
  assert.deepEqual(devicesConnectedWith('apple_health', ['apple_health']), ['apple_health'])
  assert.deepEqual(devicesConnectedWith('fitbit', ['fitbit', 'radar_armt']), ['fitbit'])
})

test('connected, including what older versions stored', () => {
  assert.equal(isConnected('radar_armt', { armt: true }), true)
  assert.equal(isConnected('apple_health', { armt: true }), true)
  assert.equal(isConnected('google_health', { googlehealth: true }), true)
  assert.equal(isConnected('fitbit', { fitbit: false, oura: true }), false)
  assert.equal(isConnected('fitbit', undefined), false)
})
