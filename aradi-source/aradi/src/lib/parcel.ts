import { Frac, ONE, ZERO, add, cmp, eq, isZero, lcmDen, mul, sub, sum, tryParse } from './frac'
import { estateShares } from './estate'
import type { Db, Parcel, Person, Regime } from './types'

export interface Holding { personId: string; share: Frac; unsettled: boolean }
export interface Step {
  kind: 'death' | 'transfer'; date?: string; personId: string; regime?: Regime; amount: Frac
  to: { personId: string; share: Frac }[]; source?: 'computed' | 'certificate'; label?: string
}
export interface ParcelResult { holdings: Holding[]; steps: Step[]; warnings: string[]; total: Frac; base: bigint }

export const isDead = (db: Db, p: Person) => !!p.deceased || !!p.deathDate || db.estates.some(e => e.personId === p.id)

/** The regime in force on a date: the land's original type, or its later type from `typeChange.date` on. */
export function regimeAt(p: Parcel, date?: string): Regime {
  const type = p.typeChange && date && date >= p.typeChange.date ? p.typeChange.to : p.landType
  return type === 'mulk' ? 'sharia' : 'intiqal'
}

export function computeParcel(db: Db, p: Parcel): ParcelResult {
  const warnings: string[] = []; const steps: Step[] = []
  const hold = new Map<string, Frac>()
  const name = (id: string) => db.persons.find(x => x.id === id)?.name ?? 'شخص محذوف'
  const credit = (id: string, f: Frac) => hold.set(id, add(hold.get(id) ?? ZERO, f))

  for (const o of p.owners) {
    const f = tryParse(o.share)
    if (!f || cmp(f, ZERO) <= 0) { warnings.push(`حصة المالك الأصلي «${name(o.personId)}» غير صالحة: ${o.share || 'فارغة'}`); continue }
    credit(o.personId, f)
  }
  const start = sum([...hold.values()])
  if (p.owners.length && !eq(start, ONE)) warnings.push(`مجموع حصص الملاك الأصليين ${start.n}/${start.d} لا يساوي واحداً صحيحاً.`)

  const death = (personId: string, date?: string): boolean => {
    const amount = hold.get(personId)
    if (!amount || isZero(amount)) return false
    const estate = db.estates.find(e => e.personId === personId)
    if (!estate) return false
    if (!date && p.typeChange) warnings.push(`وفاة «${name(personId)}» بلا تاريخ والقطعة تغيّر نوعها؛ طُبّق النوع الأصلي.`)
    const regime = regimeAt(p, date)
    const res = estateShares(db, estate, regime)
    if (!res.ok) { warnings.push(`تركة «${name(personId)}»: ${res.message}`); return false }
    const total = sum([...res.byPerson.values()])
    if (!eq(total, ONE)) warnings.push(`أنصبة تركة «${name(personId)}» مجموعها ${total.n}/${total.d} لا واحد صحيح.`)
    if (res.byPerson.has(personId)) { warnings.push(`تركة «${name(personId)}» تجعل المتوفى وارثاً لنفسه؛ لم تُوزَّع.`); return false }
    hold.delete(personId)
    const to: Step['to'] = []
    for (const [heir, share] of res.byPerson) {
      const part = mul(amount, share); credit(heir, part); to.push({ personId: heir, share: part })
      const hd = db.persons.find(x => x.id === heir)?.deathDate
      if (hd && date && hd <= date) warnings.push(`«${name(heir)}» مسجَّل أنه توفي (${hd}) قبل أو مع «${name(personId)}» (${date}) ومع ذلك له نصيب؛ علّمه «توفي قبل المورّث».`)
    }
    steps.push({ kind: 'death', date, personId, regime, amount, to, source: res.source })
    return true
  }

  type Ev = { date: string; order: number; run: () => void }
  const events: Ev[] = []
  for (const t of p.transfers) events.push({ date: t.date || '9999', order: 0, run: () => {
    const f = tryParse(t.fraction); const has = hold.get(t.fromId) ?? ZERO
    if (!f || cmp(f, ZERO) <= 0) { warnings.push(`تصرّف بكسر غير صالح: ${t.fraction || 'فارغ'}`); return }
    let amount = f
    if (cmp(f, has) > 0) { warnings.push(`«${name(t.fromId)}» تصرّف بـ ${f.n}/${f.d} وهو لا يملك وقتها إلا ${has.n}/${has.d}؛ احتُسب ما يملكه فقط.`); amount = has }
    if (isZero(amount)) return
    const left = sub(has, amount); isZero(left) ? hold.delete(t.fromId) : hold.set(t.fromId, left)
    credit(t.toId, amount)
    steps.push({ kind: 'transfer', date: t.date, personId: t.fromId, amount, to: [{ personId: t.toId, share: amount }], label: t.kind === 'sale' ? 'بيع' : 'هبة' })
  } })
  const dead = db.persons.filter(x => isDead(db, x))
  dead.forEach((x, i) => {
    const seq = db.estates.find(e => e.personId === x.id)?.seq ?? i
    events.push({ date: x.deathDate || `9999-${String(seq).padStart(6, '0')}`, order: 1, run: () => { death(x.id, x.deathDate) } })
  })
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order))
  for (const ev of events) ev.run()

  // Shares that reached someone whose own death was already replayed (undated or mis-ordered deaths).
  let rounds = 0, moved = true
  while (moved && rounds <= db.persons.length) { moved = false; rounds++; for (const x of dead) if (death(x.id, x.deathDate)) moved = true }
  if (moved) warnings.push('تسلسل دائري بين التركات (شخصان يرث كلٌّ منهما الآخر)؛ أُوقف الحساب.')

  const holdings: Holding[] = [...hold.entries()].filter(([, f]) => !isZero(f)).map(([personId, share]) => {
    const person = db.persons.find(x => x.id === personId)
    return { personId, share, unsettled: !!person && isDead(db, person) }
  }).sort((a, b) => cmp(b.share, a.share))
  for (const h of holdings) if (h.unsettled && !warnings.some(w => w.includes(`«${name(h.personId)}»`))) warnings.push(`«${name(h.personId)}» متوفى وله حصة ولم تُحصر تركته بعد.`)
  return { holdings, steps, warnings: [...new Set(warnings)], total: sum(holdings.map(h => h.share)), base: lcmDen(holdings.map(h => h.share)) }
}

export function holdingsOfPerson(db: Db, personId: string) {
  return db.parcels.flatMap(parcel => {
    const h = computeParcel(db, parcel).holdings.find(x => x.personId === personId)
    return h ? [{ parcel, share: h.share }] : []
  })
}
