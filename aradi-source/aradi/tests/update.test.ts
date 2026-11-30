import { expect, test } from 'vitest'
import { newerBuild, versionUrl } from '../src/lib/update'

const reply = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch

test('the version address comes from the repository the app was built for', () => {
  expect(versionUrl('Saeed-Stack/Sa')).toBe('https://saeed-stack.github.io/Sa/aradi/version.json')
  expect(versionUrl('')).toBe('')
})

test('an update is reported only when the published build differs', async () => {
  expect(await newerBuild('https://x/version.json', 'aaaaaaaaaaaa', reply({ build: 'bbbbbbbbbbbb', at: '2026-12-01T00:00:00Z' }))).toEqual({ build: 'bbbbbbbbbbbb', at: '2026-12-01T00:00:00Z' })
  expect(await newerBuild('https://x/version.json', 'aaaaaaaaaaaa', reply({ build: 'aaaaaaaaaaaa' }))).toBeUndefined()
})

test('no update is claimed when offline, on an error page, or on a reply that is not ours', async () => {
  expect(await newerBuild('https://x/version.json', 'aaaaaaaaaaaa', (async () => { throw new Error('offline') }) as unknown as typeof fetch)).toBeUndefined()
  expect(await newerBuild('https://x/version.json', 'aaaaaaaaaaaa', reply({ build: 'bbbbbbbbbbbb' }, false))).toBeUndefined()
  expect(await newerBuild('https://x/version.json', 'aaaaaaaaaaaa', reply({ build: '<html>' }))).toBeUndefined()
  expect(await newerBuild('', 'aaaaaaaaaaaa', reply({ build: 'bbbbbbbbbbbb' }))).toBeUndefined()
})

import { approveFor, parseApprovals, updateGate } from '../src/lib/update'
const T0 = Date.parse('2026-12-01T08:00:00Z'), H = 3600_000
test('an update waits for the developer, then opens by itself after two days', () => {
  const req = { build: 'bbbbbbbbbbbb', at: '2026-12-01T08:00:00Z' }
  expect(updateGate('bbbbbbbbbbbb', 'dev1', undefined, undefined, T0)).toEqual({ allowed: false })
  expect(updateGate('bbbbbbbbbbbb', 'dev1', undefined, req, T0 + 5 * H)).toEqual({ allowed: false, hoursLeft: 43 })
  expect(updateGate('bbbbbbbbbbbb', 'dev1', undefined, req, T0 + 48 * H)).toEqual({ allowed: true, why: 'waited' })
  expect(updateGate('cccccccccccc', 'dev1', undefined, req, T0 + 90 * H)).toEqual({ allowed: false }) // a request for an older build does not count
})

test('the developer clears one device or everyone, for one build only', () => {
  let a = approveFor(undefined, 'bbbbbbbbbbbb', 'dev1'); a = approveFor(a, 'bbbbbbbbbbbb', 'dev1')
  expect(a).toEqual({ build: 'bbbbbbbbbbbb', all: false, devices: ['dev1'] })
  expect(updateGate('bbbbbbbbbbbb', 'dev1', a, undefined, T0)).toEqual({ allowed: true, why: 'approved' })
  expect(updateGate('bbbbbbbbbbbb', 'dev2', a, undefined, T0).allowed).toBe(false)
  expect(updateGate('bbbbbbbbbbbb', 'dev2', approveFor(a, 'bbbbbbbbbbbb', 'all'), undefined, T0).allowed).toBe(true)
  expect(updateGate('cccccccccccc', 'dev1', a, undefined, T0).allowed).toBe(false)
  expect(approveFor(a, 'cccccccccccc', 'dev9')).toEqual({ build: 'cccccccccccc', all: false, devices: ['dev9'] })
  expect(parseApprovals(JSON.stringify(a))).toEqual(a); expect(parseApprovals('<html>')).toBeUndefined(); expect(parseApprovals('{"devices":[1]}')).toBeUndefined()
})

import { settled, stampUrl } from '../src/lib/update'
test('each kind of copy asks about its own download', () => {
  expect(stampUrl('Owner/Repo', 'android')).toBe('https://raw.githubusercontent.com/Owner/Repo/main/aradi-users/build-android.json')
  expect(stampUrl('Owner/Repo', 'windows')).toBe('https://raw.githubusercontent.com/Owner/Repo/main/aradi-users/build-windows.json')
  expect(stampUrl('Owner/Repo', 'file')).toBe('https://owner.github.io/Repo/aradi/version.json')
  expect(stampUrl('', 'android')).toBe('')
})
test('a build is announced only after it has been out for a day', () => {
  expect(settled('2026-12-01T08:00:00Z', T0 + 5 * H)).toBe(false)
  expect(settled('2026-12-01T08:00:00Z', T0 + 24 * H)).toBe(true)
  expect(settled(undefined, T0)).toBe(true); expect(settled('not a date', T0)).toBe(true)
})
