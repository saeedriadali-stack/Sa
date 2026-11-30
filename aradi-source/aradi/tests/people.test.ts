import { expect, test } from 'vitest'
import { personUse, removePersons } from '../src/lib/people'
import { emptyDb } from '../src/lib/store'
import type { Db } from '../src/lib/types'

const make = (): Db => {
  const db = emptyDb()
  db.persons = ['a', 'b', 'c', 'd', 'x'].map(id => ({ id, name: id, gender: 'm' as const }))
  db.estates = [
    { id: 'e1', personId: 'a', heirs: [{ id: 'h1', personId: 'b', rel: 'son' }, { id: 'h2', personId: 'c', rel: 'son', via: 'h1' }, { id: 'h3', personId: 'd', rel: 'daughter' }],
      cert: { sharia: { rows: [{ personId: 'b', shares: '2' }, { personId: 'd', shares: '1' }], use: true } }, exits: [{ personId: 'd', to: ['b'] }, { personId: 'b', to: [] }] },
    { id: 'e2', personId: 'b', heirs: [{ id: 'h4', personId: 'c', rel: 'son' }], cert: {}, exits: [] },
  ]
  db.parcels = [{ id: 'p', governorate: '', locality: '', blockNo: '1', parcelNo: '1', landType: 'mulk', owners: [{ personId: 'a', share: '1/2' }, { personId: 'x', share: '1/2' }],
    transfers: [{ id: 't1', date: '2020-01-01', kind: 'sale', fromId: 'x', toId: 'b', fraction: '1/4' }, { id: 't2', date: '2021-01-01', kind: 'gift', fromId: 'x', toId: 'd', fraction: '1/4' }] }]
  return db
}

test('says where a person is used', () => {
  expect(personUse(make(), 'b')).toEqual({ estate: true, heirOf: 1, owns: 0, transfers: 1 })
  expect(personUse(make(), 'x')).toEqual({ estate: false, heirOf: 0, owns: 1, transfers: 2 })
})

test('deleting one person leaves nothing pointing at them', () => {
  const db = make(); removePersons(db, ['b'])
  expect(db.persons.map(p => p.id)).toEqual(['a', 'c', 'd', 'x'])
  expect(db.estates.map(e => e.id)).toEqual(['e1'])
  expect(db.estates[0].heirs.map(h => h.id)).toEqual(['h3']) // h2 inherited through b, so it goes too
  expect(db.estates[0].cert.sharia!.rows).toEqual([{ personId: 'd', shares: '1' }])
  expect(db.estates[0].exits).toEqual([{ personId: 'd', to: [] }])
  expect(db.parcels[0].transfers.map(t => t.id)).toEqual(['t2'])
  expect(JSON.stringify(db)).not.toMatch(/"(personId|fromId|toId)":"b"/)
})

test('deleting everyone keeps the parcels but empties them of people', () => {
  const db = make(); removePersons(db, db.persons.map(p => p.id))
  expect([db.persons.length, db.estates.length, db.parcels.length, db.parcels[0].owners.length, db.parcels[0].transfers.length]).toEqual([0, 0, 1, 0, 0])
})
