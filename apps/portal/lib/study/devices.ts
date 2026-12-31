/**
 * Devices on a study's connect page (the `connect` task's options.devices) and which of them a
 * participant has connected. Kept free of imports so it can be tested with plain `node --test`.
 */

/**
 * Devices connected by the same thing. Apple Health data is collected by the aRMT app, so
 * logging in to the app connects both.
 */
const SAME_CONNECTION: string[][] = [['radar_armt', 'apple_health']]

// What comes back as ?success= (rest-sources source types, older app pages) that isn't a device id
const ALIASES: { [given: string]: string } = {
  googlehealth: 'google_health',
  armt: 'radar_armt',
  prmt: 'radar_prmt',
}

/** The device id for a ?success= value, e.g. "GoogleHealth" -> "google_health". */
export function connectedDeviceId(given: string): string {
  const id = given.trim().toLowerCase()
  return ALIASES[id] ?? id
}

/** The device and those connected with it, of the devices the study offers. */
export function devicesConnectedWith(deviceId: string, offered: string[]): string[] {
  const group = SAME_CONNECTION.find((g) => g.includes(deviceId)) ?? [deviceId]
  return group.filter((id) => id === deviceId || offered.includes(id))
}

/** Whether the participant has connected a device, given what's stored (including older keys). */
export function isConnected(deviceId: string, stored: { [key: string]: unknown } | undefined): boolean {
  if (!stored) return false
  const keys = Object.keys(stored).filter((key) => stored[key] === true).map(connectedDeviceId)
  const group = SAME_CONNECTION.find((g) => g.includes(deviceId)) ?? [deviceId]
  return group.some((id) => keys.includes(id))
}

/** Ids of the devices a study offers on its connect page (enabled ones). */
export function offeredDeviceIds(protocol: { protocols?: { id: string, metadata?: any }[] } | undefined): string[] {
  const devices = protocol?.protocols?.find((p) => p.id === 'connect')?.metadata?.options?.devices
  return Array.isArray(devices) ? devices.filter((d) => d?.enabled !== false && typeof d?.id === 'string').map((d) => d.id) : []
}
