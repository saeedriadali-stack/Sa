import { expect, test } from 'vitest'
import { checkActivation, deriveDevKey, issue, makeRequest, parseRequest, verify } from '../src/lib/license'

const info = { name: 'أحمد محمد', office: 'دائرة تسوية قلقيلية', phone: '0599000000', device: 'dev-12345678', date: '2026-11-29' }

test('request codes survive copy and paste', () => {
  const code = makeRequest(info)
  expect(parseRequest(code)).toEqual(info)
  expect(parseRequest('  ' + code.slice(0, 20) + '\n ' + code.slice(20) + ' ')).toEqual(info)
  for (const bad of ['', 'hello', 'ARADI-REQ-@@@', 'ARADI-REQ-e30', code.replace('ARADI-REQ-', 'ARADI-ACT-')]) expect(parseRequest(bad)).toBeNull()
})

test('only the developer password can issue a code this copy accepts', async () => {
  const dev = await deriveDevKey('كلمة سر المطوّر 2026'), again = await deriveDevKey('كلمة سر المطوّر 2026'), other = await deriveDevKey('guess')
  expect(again.pub).toBe(dev.pub); expect(other.pub).not.toBe(dev.pub)
  const code = await issue(dev, { device: info.device, name: info.name, issued: '2026-11-29', expires: '2027-11-29' })
  expect(await verify(dev.pub, code)).toMatchObject({ device: info.device, name: 'أحمد محمد' })
  expect(await checkActivation(dev.pub, code, info.device, '2026-12-01')).toMatchObject({ ok: true })
  expect(await checkActivation(dev.pub, ' ' + code.slice(0, 30) + '\n' + code.slice(30), info.device, '2026-12-01')).toMatchObject({ ok: true })

  expect(await checkActivation(dev.pub, code, 'another-device', '2026-12-01')).toMatchObject({ ok: false })
  expect(await checkActivation(dev.pub, code, info.device, '2027-11-30')).toMatchObject({ ok: false })
  expect(await verify(dev.pub, await issue(other, { device: info.device, name: 'x', issued: '2026-11-29' }))).toBeNull()
  const [head, sig] = code.split('.'); const forged = head.slice(0, -2) + (head.at(-2) === 'A' ? 'B' : 'A') + head.at(-1) + '.' + sig
  expect(await verify(dev.pub, forged)).toBeNull()
  for (const bad of ['', 'ARADI-ACT-', 'ARADI-ACT-abc', 'ARADI-ACT-abc.def', code.replace('ARADI-ACT-', '')]) expect(await verify(dev.pub, bad)).toBeNull()
  expect(await verify('bad-key', code)).toBeNull()
}, 30000)

test('a stop list is honoured only when the developer signed it', async () => {
  const { signList, verifyList, standing, mergeList } = await import('../src/lib/license')
  const dev = await deriveDevKey('كلمة سر المطوّر 2026'), other = await deriveDevKey('someone else')
  const text = await signList(dev, { issued: '2026-11-30T10:00:00Z', revoked: ['dev-A'] })
  expect(await verifyList(dev.pub, ' ' + text + '\n')).toEqual({ issued: '2026-11-30T10:00:00Z', revoked: ['dev-A'] })
  expect(await verifyList(dev.pub, await signList(other, { issued: '2027-01-01T00:00:00Z', revoked: [] }))).toBeNull()
  for (const bad of ['', '404: Not Found', 'ARADI-REV-abc.def', text.slice(0, -6)]) expect(await verifyList(dev.pub, bad)).toBeNull()

  const first = mergeList(null, { issued: '2026-11-30T10:00:00Z', revoked: ['dev-A'] }, '2026-11-30')
  expect(standing(first, 'dev-A', '2026-11-30', '2026-11-01')).toBe('revoked'); expect(standing(first, 'dev-B', '2026-11-30', '2026-11-01')).toBe('ok')
  // An older list replayed later must not lift a stop; a list that could not be fetched keeps what is known.
  expect(mergeList(first, { issued: '2026-11-01T00:00:00Z', revoked: [] }, '2026-12-01').revoked).toEqual(['dev-A'])
  expect(mergeList(first, null, '2026-12-01')).toEqual({ issued: '2026-11-30T10:00:00Z', revoked: ['dev-A'], checkedAt: '2026-12-01' })
  expect(mergeList(first, { issued: '2026-12-05T00:00:00Z', revoked: [] }, '2026-12-05').revoked).toEqual([])
  // Two weeks without reaching the list, then the device must go online once.
  expect(standing(null, 'dev-B', '2026-11-15', '2026-11-01')).toBe('ok'); expect(standing(null, 'dev-B', '2026-11-16', '2026-11-01')).toBe('stale')
  expect(standing(first, 'dev-B', '2026-12-14', '2026-11-01')).toBe('ok'); expect(standing(first, 'dev-B', '2026-12-15', '2026-11-01')).toBe('stale')
}, 30000)

test('the user password is checked without being stored', async () => {
  const { makePass, checkPass } = await import('../src/lib/license')
  const p = await makePass('سرّي-123'), q = await makePass('سرّي-123')
  expect(p.hash).not.toContain('سر'); expect(p.salt).not.toBe(q.salt); expect(p.hash).not.toBe(q.hash)
  expect(await checkPass('سرّي-123', p)).toBe(true); expect(await checkPass('سرّي-124', p)).toBe(false); expect(await checkPass('', p)).toBe(false)
  expect(await checkPass('x', { salt: '***', hash: 'y' })).toBe(false)
}, 30000)
