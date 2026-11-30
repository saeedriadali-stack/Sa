import type { Db } from './types'

export interface PersonUse { estate: boolean; heirOf: number; owns: number; transfers: number }

/** Where a person is still referenced, so the user is told what a deletion takes with it. */
export function personUse(db: Db, id: string): PersonUse {
  return {
    estate: db.estates.some(e => e.personId === id),
    heirOf: db.estates.filter(e => e.personId !== id && e.heirs.some(h => h.personId === id)).length,
    owns: db.parcels.filter(p => p.owners.some(o => o.personId === id)).length,
    transfers: db.parcels.reduce((n, p) => n + p.transfers.filter(t => t.fromId === id || t.toId === id).length, 0),
  }
}

/**
 * Delete people and everything that names them: their own estates, their place among other estates' heirs
 * (with anyone inheriting through them), certificate rows, exits, ownership rows and transfers.
 * Nothing is left pointing at a person who no longer exists.
 */
export function removePersons(db: Db, ids: Iterable<string>): void {
  const gone = new Set(ids)
  if (!gone.size) return
  db.persons = db.persons.filter(p => !gone.has(p.id))
  db.estates = db.estates.filter(e => !gone.has(e.personId))
  for (const e of db.estates) {
    const dropped = new Set(e.heirs.filter(h => gone.has(h.personId)).map(h => h.id))
    for (let grew = true; grew;) { grew = false; for (const h of e.heirs) if (h.via && dropped.has(h.via) && !dropped.has(h.id)) { dropped.add(h.id); grew = true } }
    e.heirs = e.heirs.filter(h => !dropped.has(h.id))
    for (const c of Object.values(e.cert ?? {})) if (c) c.rows = c.rows.filter(r => !gone.has(r.personId))
    e.exits = (e.exits ?? []).filter(x => !gone.has(x.personId)).map(x => ({ ...x, to: x.to.filter(t => !gone.has(t)) }))
  }
  for (const p of db.parcels) {
    p.owners = p.owners.filter(o => !gone.has(o.personId))
    p.transfers = p.transfers.filter(t => !gone.has(t.fromId) && !gone.has(t.toId))
  }
}
