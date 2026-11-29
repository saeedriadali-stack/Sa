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
