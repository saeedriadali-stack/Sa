import { DEFAULT_SETTINGS, type Db, type Estate, type Gender, type HeirEntry, type Parcel, type Rel } from '../src/lib/types'

/** Tiny builder: person ids double as names. */
export function world() {
  const db: Db = { version: 1, persons: [], estates: [], parcels: [], settings: { ...DEFAULT_SETTINGS } }
  const person = (id: string, gender: Gender = 'm', deathDate?: string) => {
    if (!db.persons.some(p => p.id === id)) db.persons.push({ id, name: id, gender, deathDate, deceased: !!deathDate })
    return id
  }
  /** heirs: [personId, rel, { via?, predeceased? }] */
  const estate = (personId: string, heirs: [string, Rel, Partial<HeirEntry>?][], extra: Partial<Estate> = {}): Estate => {
    person(personId)
    const e: Estate = {
      id: `e-${personId}`, personId, cert: {}, exits: [],
      heirs: heirs.map(([pid, rel, x]) => { person(pid, 'm'); return { id: `h-${pid}`, personId: pid, rel, ...x, via: x?.via ? `h-${x.via}` : undefined } }),
      ...extra,
    }
    db.estates.push(e); return e
  }
  const parcel = (x: Partial<Parcel>): Parcel => {
    const p: Parcel = { id: 'p' + db.parcels.length, governorate: 'نابلس', locality: 'عزموط', blockNo: '11', parcelNo: '23', landType: 'mulk', owners: [], transfers: [], ...x }
    db.parcels.push(p); return p
  }
  return { db, person, estate, parcel }
}
