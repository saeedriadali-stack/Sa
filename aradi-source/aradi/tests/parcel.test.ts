import { expect, test } from 'vitest'
import { str } from '../src/lib/frac'
import { computeParcel, holdingsOfPerson, regimeAt } from '../src/lib/parcel'
import { world } from './helpers'

const table = (r: ReturnType<typeof computeParcel>) => Object.fromEntries(r.holdings.map(h => [h.personId, str(h.share)]))

function family() {
  const w = world()
  w.person('مالك', 'm', '1980-01-01'); w.person('ابن', 'm', '2000-01-01')
  w.estate('مالك', [['أرملة', 'wife'], ['ابن', 'son'], ['بنت', 'daughter']])
  w.estate('ابن', [['أرملة', 'mother'], ['حفيدة', 'daughter'], ['بنت', 'sisterFull']])
  return w
}

test('two generations on mulk land', () => {
  const w = family()
  const r = computeParcel(w.db, w.parcel({ owners: [{ personId: 'مالك', share: '1' }] }))
  // owner: wife 1/8, son 7/12, daughter 7/24. son: mother 1/6, daughter 1/2, full sister the rest (1/3).
  expect(table(r)).toEqual({ بنت: '35/72', حفيدة: '7/24', أرملة: '2/9' })
  expect(str(r.total)).toBe('1'); expect(r.base).toBe(72n); expect(r.warnings).toEqual([])
  expect(r.steps.map(s => [s.personId, s.regime, str(s.amount)])).toEqual([['مالك', 'sharia', '1'], ['ابن', 'sharia', '7/12']])
  expect(holdingsOfPerson(w.db, 'حفيدة').map(h => str(h.share))).toEqual(['7/24'])
})

test('the same family on miri land, and a parcel that changed type', () => {
  const w = family()
  const miri = computeParcel(w.db, w.parcel({ landType: 'miri', owners: [{ personId: 'مالك', share: '1' }] }))
  // owner: wife 1/4, son 3/8, daughter 3/8. son: mother 1/6, his daughter 5/6.
  expect(table(miri)).toEqual({ بنت: '3/8', حفيدة: '5/16', أرملة: '5/16' })
  const p = w.parcel({ landType: 'miri', typeChange: { date: '1990-01-01', to: 'mulk' }, owners: [{ personId: 'مالك', share: '1' }] })
  expect([regimeAt(p, '1980-01-01'), regimeAt(p, '2000-01-01'), regimeAt(p)]).toEqual(['intiqal', 'sharia', 'intiqal'])
  expect(table(computeParcel(w.db, p))).toEqual({ بنت: '1/2', أرملة: '5/16', حفيدة: '3/16' })
})

test('unsettled estates, bad owners and transfers warn instead of failing', () => {
  const w = world()
  w.person('أ', 'm', '1990-01-01'); w.person('ب'); w.person('ج')
  const p = w.parcel({ owners: [{ personId: 'أ', share: '1/2' }, { personId: 'ب', share: '1/4' }, { personId: 'ج', share: 'خطأ' }],
    transfers: [{ id: 't', date: '1985-01-01', kind: 'sale', fromId: 'ب', toId: 'ج', fraction: '1/2' }] })
  const r = computeParcel(w.db, p)
  expect(table(r)).toEqual({ أ: '1/2', ج: '1/4' })
  expect(str(r.total)).toBe('3/4')
  expect(r.holdings.find(h => h.personId === 'أ')?.unsettled).toBe(true)
  expect(r.warnings.join('\n')).toMatch(/غير صالحة/)
  expect(r.warnings.join('\n')).toMatch(/لا يساوي واحداً/)
  expect(r.warnings.join('\n')).toMatch(/لا يملك وقتها/)
  expect(r.warnings.join('\n')).toMatch(/لم تُحصر تركته/)
})

test('undated and circular chains terminate', () => {
  const w = world()
  w.person('أ'); w.person('ب')
  w.estate('أ', [['ب', 'son']]); w.estate('ب', [['ج', 'son']])
  expect(table(computeParcel(w.db, w.parcel({ owners: [{ personId: 'أ', share: '1' }] })))).toEqual({ ج: '1' })
  const c = world()
  c.estate('س', [['ص', 'brotherFull']]); c.estate('ص', [['س', 'brotherFull']])
  const r = computeParcel(c.db, c.parcel({ owners: [{ personId: 'س', share: '1' }] }))
  expect(r.warnings.join('\n')).toMatch(/دائري/); expect(str(r.total)).toBe('1')
})

test('an heir recorded dead before the deceased is flagged', () => {
  const w = world()
  w.person('أب', 'm', '2000-01-01'); w.person('ابن', 'm', '1995-01-01')
  w.estate('أب', [['ابن', 'son']])
  expect(computeParcel(w.db, w.parcel({ owners: [{ personId: 'أب', share: '1' }] })).warnings.join('\n')).toMatch(/توفي قبل المورّث/)
})
