import { expect, test } from 'vitest'
import { searchAll } from '../src/lib/search'
import { emptyDb } from '../src/lib/store'

const db = () => {
  const d = emptyDb()
  d.persons = [{ id: 'a', name: 'أحمد محمود سعيد عودة', gender: 'm' }, { id: 'b', name: 'ليلى حسن', gender: 'f' }]
  d.parcels = [{ id: 'p', governorate: 'قلقيلية', locality: 'عزون', blockNo: '11', blockName: 'خلة الدالية', parcelNo: '23', landType: 'mulk', owners: [{ personId: 'a', share: '1' }], transfers: [] }]
  d.docs = [{ id: 'd', kind: 'objection', source: 'settlement', serial: 1, number: '45/2026', receivedAt: '2026-11-01', needsReply: true, replied: false, files: [], parties: 'احمد محمود سعيد عوده ضد ليلى حسن', subject: 'اعتراض على الحدود', blockNo: '11', parcelNo: '23' }]
  d.seizures = [{ id: 's', name: 'أحمد محمود سعيد عودة', idNo: '912345678', number: '512/2026', files: [], addedAt: '2026-11-30' }]
  d.postings = [{ id: 'x', locality: 'عزون', blockNo: '11', kind: 'rights', postedAt: '2026-11-10', source: 'manual' }]
  return d
}
const keys = (q: string) => searchAll(db(), q).map(g => `${g.key}:${g.total}`)

test('one query reaches every kind of record, whatever the spelling', () => {
  expect(keys('احمد عوده')).toEqual(['seizures:1', 'people:1', 'parcels:1', 'docs:1'])
  expect(keys('١١/٢٣')).toEqual(['parcels:1', 'docs:1'])
  expect(keys('45/2026')).toEqual(['docs:1'])
  expect(keys('عزون')).toEqual(['parcels:1', 'postings:1'])
  expect(keys('912345678')).toEqual(['seizures:1'])
  expect(keys('')).toEqual([]); expect(keys('لا يوجد شيء كهذا')).toEqual([])
})

test('results say when a seizure is involved', () => {
  const g = Object.fromEntries(searchAll(db(), 'احمد').map(x => [x.key, x.items[0]]))
  expect([g.people.flag, g.parcels.flag, g.docs.flag, g.seizures.flag]).toEqual(['حجز — تطابق تام', 'صاحب حصة: حجز — تطابق تام', 'طرف: حجز — تطابق تام', 'قائم'])
  expect([g.people.tone, g.parcels.tone, g.docs.tone]).toEqual(['m-red', 'm-red', 'm-red'])
  const lifted = db(); lifted.seizures[0].lifted = true
  expect(searchAll(lifted, 'احمد').map(x => x.items[0].flag)).toEqual(['رُفع', undefined, undefined, undefined])
})
