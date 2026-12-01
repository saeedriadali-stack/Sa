// One search over everything the app holds: people, parcels, court papers, seizures, posted blocks and monthly reports.
import { KIND, docTitle, sourceLabel } from './archive'
import { clean } from './extract'
import { POSTING } from './office'
import { computeParcel } from './parcel'
import { LEVEL, LEVEL_CLASS, checkLines, seizedPersons } from './seizure'
import type { Db } from './types'

export interface Found { title: string; sub?: string; href: string; flag?: string; tone?: string }
export interface Group { key: string; label: string; icon: string; total: number; items: Found[] }

/** Text as typed, reduced so that spelling variants and Arabic digits do not hide a match. */
export const foldText = (s: string) => clean(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase()

const LIMIT = 25
/** Every record that contains all the words of the query, grouped by kind. An empty query finds nothing. */
export function searchAll(db: Db, query: string): Group[] {
  const words = foldText(query).split(' ').filter(Boolean)
  if (!words.length) return []
  const hit = (...parts: (string | number | undefined)[]) => { const hay = foldText(parts.filter(p => p !== undefined && p !== '').join(' · ')); return words.every(w => hay.includes(w)) }
  const group = (key: string, label: string, icon: string, all: Found[]): Group => ({ key, label, icon, total: all.length, items: all.slice(0, LIMIT) })
  const seized = seizedPersons(db)
  const name = (id: string) => db.persons.find(p => p.id === id)?.name ?? ''

  const people = db.persons.filter(p => hit(p.name, p.notes)).map(p => ({ title: p.name || 'بلا اسم', sub: p.deceased || p.deathDate ? `متوفى${p.deathDate ? ' ' + p.deathDate : ''}` : undefined, href: db.estates.some(e => e.personId === p.id) ? '#/estate/' + p.id : '#/people', flag: seized.has(p.id) ? `حجز — ${LEVEL[seized.get(p.id)!.level]}` : undefined, tone: seized.has(p.id) ? LEVEL_CLASS[seized.get(p.id)!.level] : undefined }))
  // A parcel is found by anyone connected to it: the recorded owners and whoever holds a share today.
  const parcels = db.parcels.map(p => { let holders: string[] = []; try { holders = computeParcel(db, p).holdings.map(h => h.personId) } catch { /* an unfinished chain still has its recorded owners */ } return { p, ids: [...new Set([...p.owners.map(o => o.personId), ...holders])] } })
    .filter(({ p, ids }) => hit(p.governorate, p.locality, p.blockName, p.quarter, `حوض ${p.blockNo}`, `قطعة ${p.parcelNo}`, `${p.blockNo}/${p.parcelNo}`, p.notes, ...ids.map(name)))
    .map(({ p, ids }) => ({ title: `${p.locality || 'قطعة'} — حوض ${p.blockNo} / قطعة ${p.parcelNo}`, sub: [p.blockName, p.governorate, p.owners.map(o => name(o.personId)).filter(Boolean).slice(0, 3).join('، ')].filter(Boolean).join(' — ') || undefined, href: '#/parcel/' + p.id, ...(() => { const hit = ids.map(id => seized.get(id)).filter(Boolean).sort((x, y) => Object.keys(LEVEL).indexOf(x!.level) - Object.keys(LEVEL).indexOf(y!.level))[0]; return hit ? { flag: `صاحب حصة: حجز — ${LEVEL[hit.level]}`, tone: LEVEL_CLASS[hit.level] } : {} })() }))
  const active = db.seizures.filter(s => !s.lifted)
  const docs = db.docs.filter(d => hit(KIND[d.kind], d.number, sourceLabel(d), d.subject, d.parties, d.requested, d.locality, d.blockNo && `حوض ${d.blockNo}`, d.parcelNo && `قطعة ${d.parcelNo}`, d.blockNo && d.parcelNo && `${d.blockNo}/${d.parcelNo}`, d.outNumber, d.notes, d.text))
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    .map(d => ({ title: docTitle(d), sub: [sourceLabel(d), d.date ?? d.receivedAt, d.subject ?? d.parties].filter(Boolean).join(' — '), href: '#/doc/' + d.id, ...(() => { const hit = d.parties ? checkLines(active, [{ where: '', text: d.parties }])[0] : undefined; return hit ? { flag: `طرف: حجز — ${LEVEL[hit.level]}`, tone: LEVEL_CLASS[hit.level] } : {} })() }))
  const seizures = db.seizures.filter(s => hit(s.name, s.idNo, s.number, s.source, s.amount, s.notes))
    .map(s => ({ title: s.name, sub: [s.idNo && `هوية ${s.idNo}`, s.number && `كتاب ${s.number}`, s.date, s.source].filter(Boolean).join(' — ') || undefined, href: '#/seizures', flag: s.lifted ? 'رُفع' : 'قائم', tone: s.lifted ? 'replied' : 'm-red' }))
  const postings = db.postings.filter(p => hit(p.locality, `حوض ${p.blockNo}`, p.blockName, POSTING[p.kind], p.postedAt, p.notes))
    .map(p => ({ title: `${p.locality} — حوض ${p.blockNo}${p.blockName ? ` (${p.blockName})` : ''}`, sub: `${POSTING[p.kind]} — عُلّق في ${p.postedAt}`, href: '#/basins' }))
  const reports = db.reports.filter(r => hit(r.office, r.month, r.notes, r.text)).map(r => ({ title: `${r.office} — ${r.month}`, sub: r.notes, href: '#/reports' }))

  return [group('seizures', 'الحجوزات', '⛔', seizures), group('people', 'الأشخاص', '👥', people), group('parcels', 'القطع', '🗺️', parcels), group('docs', 'الأرشيف', '🗂️', docs), group('postings', 'الأحواض المعلّقة', '📋', postings), group('reports', 'التقارير', '📊', reports)].filter(g => g.total)
}
