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
