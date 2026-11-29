import { expect, test } from 'vitest'
import { checkCertificate, computeEstate, estateShares } from '../src/lib/estate'
import { str } from '../src/lib/frac'
import { world } from './helpers'

const shares = (r: ReturnType<typeof computeEstate>) => (r.ok ? Object.fromEntries([...r.byPerson].map(([k, v]) => [k, str(v)])) : r.message)

test('obligatory bequest is capped at a third', () => {
  const w = world()
  const e = w.estate('جد', [['حي', 'son'], ['ميت', 'son', { predeceased: true }], ['حفيد', 'son', { via: 'ميت' }], ['حفيدة', 'daughter', { via: 'ميت' }]], { wasiyya: true })
  expect(shares(computeEstate(w.db, e, 'sharia'))).toEqual({ حي: '2/3', حفيد: '2/9', حفيدة: '1/9' })
  e.wasiyya = false
  expect(shares(computeEstate(w.db, e, 'sharia'))).toEqual({ حي: '1' })
  expect(shares(computeEstate(w.db, e, 'intiqal'))).toEqual({ حي: '1/2', حفيد: '1/4', حفيدة: '1/4' })
})

test('bequest below the cap keeps the dead son’s own share', () => {
  const w = world()
  const e = w.estate('جد', [['أ', 'son'], ['ب', 'son'], ['ج', 'son'], ['ميت', 'son', { predeceased: true }], ['حفيد', 'son', { via: 'ميت' }]], { wasiyya: true })
  expect(shares(computeEstate(w.db, e, 'sharia'))).toEqual({ أ: '1/4', ب: '1/4', ج: '1/4', حفيد: '1/4' })
})

test('grandchildren through a daughter are not sharia heirs', () => {
  const w = world()
  const e = w.estate('جدة', [['ابن', 'son'], ['بنت', 'daughter', { predeceased: true }], ['سبط', 'son', { via: 'بنت' }]])
  const r = computeEstate(w.db, e, 'sharia')
  expect(shares(r)).toEqual({ ابن: '1' })
  expect(r.ok && r.rows.find(x => x.personId === 'سبط')?.reason).toContain('ذوي الأرحام')
})

test('takharuj hands the share to the remaining heirs in proportion', () => {
  const w = world()
  const e = w.estate('أب', [['زوجة', 'wife'], ['ابن', 'son'], ['بنت', 'daughter']], { exits: [{ personId: 'بنت', to: [] }] })
  expect(shares(computeEstate(w.db, e, 'sharia'))).toEqual({ زوجة: '3/17', ابن: '14/17' })
  e.exits = [{ personId: 'بنت', to: ['ابن'] }]
  expect(shares(computeEstate(w.db, e, 'sharia'))).toEqual({ زوجة: '1/8', ابن: '7/8' })
})

test('certificate check', () => {
  const w = world()
  const e = w.estate('أب', [['زوجة', 'wife'], ['ابن', 'son'], ['بنت', 'daughter']])
  expect(checkCertificate(w.db, e, 'sharia')).toBeNull()
  e.cert.sharia = { base: '24', use: true, rows: [{ personId: 'زوجة', shares: '3' }, { personId: 'ابن', shares: '١٤' }, { personId: 'بنت', shares: '7' }] }
  expect(checkCertificate(w.db, e, 'sharia')).toMatchObject({ allMatch: true, sumOk: true, base: 24n })
  expect(estateShares(w.db, e, 'sharia')).toMatchObject({ ok: true, source: 'certificate' })

  e.cert.sharia.rows[2].shares = '8'
  const bad = checkCertificate(w.db, e, 'sharia')!
  expect(bad.sumOk).toBe(false); expect(bad.allMatch).toBe(false)
  expect(bad.rows.map(r => r.match)).toEqual([true, true, false])
  expect(shares(estateShares(w.db, e, 'sharia'))).toEqual({ زوجة: '3/25', ابن: '14/25', بنت: '8/25' })

  e.cert.sharia.rows = [{ personId: 'زوجة', shares: '3' }, { personId: 'ابن', shares: '21' }, { personId: 'غريب', shares: 'abc' }, { personId: 'دخيل', shares: '0' }]
  const c = checkCertificate(w.db, e, 'sharia')!
  expect(c.missingInCert).toEqual(['بنت']); expect(c.allMatch).toBe(false)
  e.cert.sharia.rows.push({ personId: 'غريب', shares: '1' })
  expect(checkCertificate(w.db, e, 'sharia')!.unknownInCert).toEqual(['غريب'])

  e.cert.sharia.use = false
  expect(estateShares(w.db, e, 'sharia')).toMatchObject({ source: 'computed' })
})

test('no living heirs is refused, never guessed', () => {
  const w = world()
  expect(computeEstate(w.db, w.estate('أ', []), 'sharia').ok).toBe(false)
  expect(computeEstate(w.db, w.estate('ب', [['ميت', 'son', { predeceased: true }]]), 'intiqal').ok).toBe(false)
  const broken = w.estate('ج', [['تائه', 'son', { via: 'لاأحد' }]])
  expect(computeEstate(w.db, broken, 'sharia').ok).toBe(false)
})
