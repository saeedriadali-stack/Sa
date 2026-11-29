import { F, Frac, ONE, ZERO, add, cmp, div, eq, isZero, mul, sub, sum } from './frac'
import { solveIntiqal, type INode } from './intiqal'
import { solveSharia, type Claimant, type Cls, type Share } from './sharia'
import type { Db, Estate, Gender, HeirEntry, Regime, Rel } from './types'

export interface Row { entryId?: string; personId: string; share: Frac; reason: string }
export type EstateResult =
  | { ok: true; source: 'computed' | 'certificate'; rows: Row[]; byPerson: Map<string, Frac>; notes: string[] }
  | { ok: false; message: string }

const FEMALE_RELS: Rel[] = ['wife', 'daughter', 'mother', 'grandmotherPat', 'grandmotherMat', 'sisterFull', 'sisterPat', 'sisterMat']
export const relGender = (rel: Rel): Gender => (FEMALE_RELS.includes(rel) ? 'f' : 'm')
const MALE_LINE_ROOTS: Rel[] = ['son', 'brotherFull', 'brotherPat', 'uncleFull', 'unclePat']

/** Root-to-entry chain; null when `via` points nowhere or loops. */
function chain(e: Estate, entry: HeirEntry): HeirEntry[] | null {
  const path = [entry]
  for (let cur = entry; cur.via;) {
    const up = e.heirs.find(h => h.id === cur.via)
    if (!up || path.includes(up)) return null
    path.unshift(up); cur = up
  }
  return path
}

function shariaClaimant(e: Estate, entry: HeirEntry): Claimant | 'arham' | null {
  const path = chain(e, entry)
  if (!path) return null
  const gender = relGender(entry.rel)
  if (path.length === 1) return { key: entry.id, cls: entry.rel, gender, depth: 1 }
  const root = path[0].rel
  const maleLine = MALE_LINE_ROOTS.includes(root) && path.slice(1, -1).every(p => p.rel === 'son')
  if (!maleLine) return 'arham'
  const cls: Cls = root === 'son' ? 'sonLine' : root
  return { key: entry.id, cls, gender, depth: path.length }
}

function intiqalNodes(e: Estate): INode[] {
  const build = (h: HeirEntry, seen: string[]): INode => ({
    key: h.id, rel: h.rel, alive: !h.predeceased,
    children: seen.includes(h.id) ? [] : e.heirs.filter(c => c.via === h.id).map(c => build(c, [...seen, h.id])),
  })
  return e.heirs.filter(h => !h.via).map(h => build(h, []))
}

function shariaShares(db: Db, e: Estate): { ok: true; shares: Share[]; notes: string[] } | { ok: false; message: string } {
  const living = e.heirs.filter(h => !h.predeceased)
  const arham: Share[] = []; const claimants: Claimant[] = []
  for (const h of living) {
    const c = shariaClaimant(e, h)
    if (c === 'arham' || c === null) arham.push({ key: h.id, share: ZERO, reason: c === null ? 'صلة غير مكتملة: الأصل المشار إليه غير موجود' : 'من ذوي الأرحام: لا يرث مع أصحاب الفروض والعصبات' })
    else claimants.push(c)
  }
  const base = solveSharia(claimants, db.settings)
  if (!base.ok) return base
  let shares = [...base.shares, ...arham]; const notes = [...base.notes]

  // Obligatory bequest to the children of a son who died before his parent, when they inherit nothing.
  if (e.wasiyya) {
    const deadSons = e.heirs.filter(h => !h.via && h.rel === 'son' && h.predeceased)
      .map(son => ({ son, kids: living.filter(k => k.via === son.id) }))
      .filter(x => x.kids.length && x.kids.every(k => isZero(shares.find(s => s.key === k.id)?.share ?? ZERO)))
    if (deadSons.length) {
      const below = (id: string): string[] => e.heirs.filter(h => h.via === id).flatMap(h => [h.id, ...below(h.id)])
      const hidden = new Set(deadSons.flatMap(x => below(x.son.id)))
      const hypo = solveSharia([...claimants.filter(c => !hidden.has(c.key)), ...deadSons.map(x => ({ key: `w:${x.son.id}`, cls: 'son' as Cls, gender: 'm' as Gender, depth: 1 }))], db.settings)
      if (hypo.ok) {
        const want = deadSons.map(x => hypo.shares.find(s => s.key === `w:${x.son.id}`)!.share)
        const total = sum(want); const cap = F(1, 3)
        const scale = cmp(total, cap) > 0 ? div(cap, total) : ONE
        const given = mul(total, scale)
        shares = shares.map(s => ({ ...s, share: mul(s.share, sub(ONE, given)) }))
        deadSons.forEach((x, i) => {
          const units = x.kids.reduce((n, k) => n + (relGender(k.rel) === 'm' ? 2 : 1), 0)
          for (const k of x.kids) {
            const row = shares.find(s => s.key === k.id)!
            row.share = mul(mul(want[i], scale), F(relGender(k.rel) === 'm' ? 2 : 1, units))
            row.reason = 'وصية واجبة بمقدار نصيب أبيه المتوفى' + (eq(scale, ONE) ? '' : ' (رُدّت إلى الثلث)')
          }
        })
        notes.push(`وصية واجبة لأولاد الابن المتوفى قبل المورّث: ${given.n}/${given.d} من التركة، والباقي للورثة.`)
      }
    }
  }
  return { ok: true, shares, notes }
}

/** Shares by the engines, with bequest and takharuj applied; ignores any certificate. */
export function computeEstate(db: Db, e: Estate, regime: Regime): EstateResult {
  if (!e.heirs.some(h => !h.predeceased)) return { ok: false, message: 'لا يوجد ورثة أحياء مُدخَلون لهذه التركة.' }
  const solved = regime === 'sharia' ? shariaShares(db, e) : solveIntiqal(intiqalNodes(e))
  if (!solved.ok) return solved
  const rows: Row[] = solved.shares.map(s => ({ entryId: s.key, personId: e.heirs.find(h => h.id === s.key)!.personId, share: s.share, reason: s.reason }))
  const notes = [...solved.notes]
  for (const ex of e.exits ?? []) {
    const mine = rows.filter(r => r.personId === ex.personId && !isZero(r.share))
    const amount = sum(mine.map(r => r.share))
    if (isZero(amount)) continue
    const wanted = ex.to.length ? ex.to : [...new Set(rows.map(r => r.personId))]
    const targets = rows.filter(r => r.personId !== ex.personId && wanted.includes(r.personId) && (ex.to.length > 0 || !isZero(r.share)))
    if (!targets.length) { notes.push('تخارج بلا مستفيد صالح: تُجوهل.'); continue }
    const pool = sum(targets.map(r => r.share))
    for (const t of targets) {
      const part = isZero(pool) ? div(amount, F(targets.length)) : mul(amount, div(t.share, pool))
      t.share = add(t.share, part); t.reason += ' + نصيب متخارج'
    }
    for (const r of mine) { r.share = ZERO; r.reason = 'خرج من التركة بالتخارج' }
  }
  return { ok: true, source: 'computed', rows, byPerson: collect(rows), notes }
}

function collect(rows: Row[]) {
  const m = new Map<string, Frac>()
  for (const r of rows) if (!isZero(r.share)) m.set(r.personId, add(m.get(r.personId) ?? ZERO, r.share))
  return m
}

const int = (text: string | undefined): bigint | null => {
  const t = (text ?? '').trim().replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660))
  return /^\d+$/.test(t) ? BigInt(t) : null
}

/** Certificate rows with a usable share count. */
function certRows(e: Estate, regime: Regime) {
  const cert = e.cert?.[regime]
  if (!cert) return null
  const rows = cert.rows.map(r => ({ personId: r.personId, n: int(r.shares) })).filter((r): r is { personId: string; n: bigint } => r.n !== null && r.n > 0n)
  if (!rows.length) return null
  const total = rows.reduce((a, r) => a + r.n, 0n)
  return { cert, rows, total, base: int(cert.base) ?? total }
}

/** What the parcel computation uses: the court certificate when one is entered and switched on, else our own arithmetic. */
export function estateShares(db: Db, e: Estate, regime: Regime): EstateResult {
  const c = certRows(e, regime)
  if (!c || !c.cert.use) return computeEstate(db, e, regime)
  const rows: Row[] = c.rows.map(r => ({ personId: r.personId, share: F(r.n, c.total), reason: `${r.n} من ${c.total} سهماً حسب حجة حصر الإرث` }))
  const notes = c.base === c.total ? [] : [`مجموع أسهم الحجة ${c.total} لا يساوي أصل المسألة المُدخل ${c.base}؛ حُسبت الحصص من المجموع.`]
  return { ok: true, source: 'certificate', rows, byPerson: collect(rows), notes }
}

export interface CertCheck {
  base: bigint; total: bigint; sumOk: boolean
  rows: { personId: string; cert: Frac; computed: Frac | null; match: boolean }[]
  missingInCert: string[]; unknownInCert: string[]; computedError?: string; allMatch: boolean
}

/** Arithmetic check of a court certificate against the engine; says nothing about its authenticity. */
export function checkCertificate(db: Db, e: Estate, regime: Regime): CertCheck | null {
  const c = certRows(e, regime)
  if (!c) return null
  const computed = computeEstate(db, e, regime)
  const mine = computed.ok ? computed.byPerson : null
  const rows = c.rows.map(r => {
    const cert = F(r.n, c.base), comp = mine ? mine.get(r.personId) ?? ZERO : null
    return { personId: r.personId, cert, computed: comp, match: !!comp && eq(cert, comp) }
  })
  const inCert = new Set(c.rows.map(r => r.personId)), known = new Set(e.heirs.map(h => h.personId))
  const missingInCert = mine ? [...mine.keys()].filter(p => !inCert.has(p)) : []
  const unknownInCert = [...inCert].filter(p => !known.has(p))
  const sumOk = c.total === c.base
  return {
    base: c.base, total: c.total, sumOk, rows, missingInCert, unknownInCert,
    computedError: computed.ok ? undefined : computed.message,
    allMatch: sumOk && computed.ok && rows.every(r => r.match) && !missingInCert.length && !unknownInCert.length,
  }
}
