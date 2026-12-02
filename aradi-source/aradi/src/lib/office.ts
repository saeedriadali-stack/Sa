// The department's own registers: posted block tables (الأحواض المعلّقة) and the offices' monthly reports.
import { addDays, daysBetween, today } from './archive'
import { clean, findDates, normalize } from './extract'
import type { Db, Indicator, MonthlyReport, Posting, PostingKind } from './types'

export const POSTING: Record<PostingKind, string> = { rights: 'جدول حقوق', claims: 'جدول ادعاءات', announcement: 'إعلان تسوية', other: 'أخرى' }
export const POSTING_ORDER = Object.keys(POSTING) as PostingKind[]
export const SOURCE_OF: Record<Posting['source'], string> = { facebook: 'صفحة الفيسبوك', authority: 'موقع الهيئة', manual: 'إدخال يدوي' }

const fold = (s: string) => normalize(s).replace(/ة/g, 'ه').trim()
export const objectionEnds = (p: Posting, days: number) => p.endsAt ?? addDays(p.postedAt, days)
/** Still inside the objection period on `now`. */
export const isOpen = (p: Posting, days: number, now = today()) => p.kind !== 'announcement' && p.kind !== 'other' && daysBetween(now, objectionEnds(p, days)) >= 0

type Table = Pick<Posting, 'locality' | 'blockNo' | 'quarterNo' | 'kind' | 'postedAt'> & Partial<Pick<Posting, 'source' | 'link'>>
const town = (s: string) => fold(s).replace(/\s+/g, ' ')
/**
 * The same posted table told twice, e.g. once from the authority's site and once from a Facebook post: same town, block and kind,
 * the same quarter (or one telling leaves the quarter out), and posting days no more than two weeks apart, since a post often
 * goes up a few days after the table does. Entries from the authority's site are never folded into each other this way.
 */
export function sameTable(a: Table, b: Table): boolean {
  // Two entries both taken from the authority's site are two tables there (a re-posting, or separate parcels of one block) unless they are the very same file.
  if (a.source === 'authority' && b.source === 'authority') return a.link !== undefined && a.link === b.link
  return a.kind === b.kind && a.blockNo.trim() !== '' && a.blockNo.trim() === b.blockNo.trim() && town(a.locality) === town(b.locality)
    && (!a.quarterNo || !b.quarterNo || a.quarterNo === b.quarterNo) && Math.abs(daysBetween(a.postedAt, b.postedAt)) <= 14
}
const RANK: Record<Posting['source'], number> = { authority: 0, facebook: 1, manual: 2 }
/** One record out of two tellings: the authority's is kept as the base, and whatever it lacks is taken from the other. */
export function mergeTable(a: Posting, b: Posting): Posting {
  const [keep, other] = RANK[a.source] <= RANK[b.source] ? [a, b] : [b, a]
  return { ...keep, blockName: keep.blockName ?? other.blockName, quarterNo: keep.quarterNo ?? other.quarterNo, quarter: keep.quarter ?? other.quarter, endsAt: keep.endsAt ?? other.endsAt, link: keep.link ?? other.link,
    notes: [keep.notes, other.notes].filter((n, i, all) => n && all.indexOf(n) === i).join(' — ') || undefined }
}
/** The register with each table kept once; `merged` is how many repeats were folded in. */
export function dedupePostings(list: Posting[]): { list: Posting[]; merged: number } {
  const out: Posting[] = []; let merged = 0
  for (const p of list) { const i = out.findIndex(o => sameTable(o, p)); if (i < 0) out.push(p); else { out[i] = mergeTable(out[i], p); merged++ } }
  return { list: out, merged }
}

export interface PostingFilter { locality?: string; kind?: PostingKind | ''; from?: string; to?: string }
export function filterPostings(list: Posting[], f: PostingFilter): Posting[] {
  return list.filter(p => (!f.locality || p.locality === f.locality) && (!f.kind || p.kind === f.kind) && (!f.from || p.postedAt >= f.from) && (!f.to || p.postedAt <= f.to))
    .sort((a, b) => b.postedAt.localeCompare(a.postedAt) || a.locality.localeCompare(b.locality, 'ar') || Number(a.blockNo) - Number(b.blockNo))
}
export function postingStats(list: Posting[], days: number, now = today()) {
  const byLocality = new Map<string, number>(), byKind = new Map<PostingKind, number>()
  for (const p of list) { byLocality.set(p.locality || 'غير محدد', (byLocality.get(p.locality || 'غير محدد') ?? 0) + 1); byKind.set(p.kind, (byKind.get(p.kind) ?? 0) + 1) }
  return { total: list.length, open: list.filter(p => isOpen(p, days, now)).length, localities: byLocality.size,
    byLocality: [...byLocality].sort((a, b) => b[1] - a[1]), byKind: POSTING_ORDER.map(k => [k, byKind.get(k) ?? 0] as const).filter(([, n]) => n) }
}

/**
 * Rows suggested from the text of an announcement (a Facebook post, a page of the authority's site, an OCR'd image).
 * One row per block number found; the town is the first known town mentioned.
 */
export function parsePost(raw: string, localities: string[], now = today()): Omit<Posting, 'id' | 'source'>[] {
  // `shown` keeps the original spelling; `t` is the same text letter for letter with variants unified, for matching.
  const shown = clean(raw), t = shown.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  if (!t.trim()) return []
  // A town named after "من أراضي" is the one meant; one named after "محافظة" is only the letterhead.
  const rank = (at: number) => { const before = t.slice(Math.max(0, at - 14), at); return /(اراضي|قريه|بلده|مدينه)\s+$/.test(before) ? 0 : /محافظه\s+$/.test(before) ? 2 : 1 }
  const known = localities.flatMap(l => { const f = fold(l), hits: { l: string; at: number; rank: number }[] = []; for (let at = t.indexOf(f); at >= 0; at = t.indexOf(f, at + 1)) hits.push({ l, at, rank: rank(at) }); return hits })
    .sort((a, b) => a.rank - b.rank || b.l.length - a.l.length || a.at - b.at)
  const guess = /(?:اراضي|قريه|بلده|مدينه)\s+(?!محافظه)([ء-ي]{2,})/.exec(t)
  const locality = known[0] && known[0].rank < 2 ? known[0].l : guess ? shown.slice(guess.index + guess[0].lastIndexOf(guess[1]), guess.index + guess[0].length) : known[0]?.l ?? ''
  const kind: PostingKind = /جدول(?:ي)? الحقوق|جداول الحقوق/.test(t) ? 'rights' : /جدول(?:ي)? الادعاءات|جداول الادعاءات/.test(t) ? 'claims' : /اعلان تسويه|امر تسويه|بدء اعمال التسويه/.test(t) ? 'announcement' : 'other'
  const dates = findDates(t)
  // "تنتهي مدة الاعتراض بتاريخ…" is the end of the period, not the day the table went up.
  const endAt = /(?:تنتهي|ينتهي|انتهاء|اخر موعد|حتي تاريخ|لغايه|ولغايه)[^\n]{0,40}?(?=\d)/.exec(t); const end = endAt && dates.find(d => d.at >= endAt.index && d.at - endAt.index < 80)
  const postedAt = dates.find(d => d !== end)?.iso ?? now
  const endsAt = end && end.iso > postedAt ? end.iso : undefined
  // "الحي رقم (2) المسمى الحارة الشرقية", "حي 3"
  const q = /(?<![ء-ي])(?:ال)?حي\s*(?:رقم)?\s*[:(]?\s*(\d{1,4})\s*\)?(?:\s*(?:المسمي|المسماه|المعروف ب|[-–])\s*\(?([ء-ي ]{3,30}?)\)?(?=\s*(?:من|في|،|,|\.|\n|$)))?/.exec(t)
  const quarterNo = q?.[1], quarter = q?.[2] ? shown.slice(q.index + q[0].lastIndexOf(q[2]), q.index + q[0].lastIndexOf(q[2]) + q[2].length).trim() : undefined
  const rows = new Map<string, string | undefined>()
  // "حوض رقم (5) المسمى خلة الدالية", "الأحواض رقم 3، 4 و 7", "حوض 12"
  for (const m of t.matchAll(/(?:ال)?(?:حوض|احواض)(?:\s*(?:ذات|ذوات))?\s*(?:رقم|الارقام|ارقام)?\s*[:(]?\s*((?:\d{1,5}\s*[،,و\-\s)(]*)+)(?:\s*(?:المسمي|المسماه|المعروف ب|[-–])\s*\(?([ء-ي ]{3,30}?)\)?(?=\s*(?:من|في|،|,|\.|$)))?/g)) {
    const numbers = m[1].match(/\d{1,5}/g) ?? []
    const name = m[2] && numbers.length === 1 ? shown.slice(m.index + m[0].lastIndexOf(m[2]), m.index + m[0].lastIndexOf(m[2]) + m[2].length).trim() : undefined
    for (const n of numbers) if (!rows.has(n)) rows.set(n, name)
  }
  return [...rows].map(([blockNo, blockName]) => ({ locality, blockNo, blockName, kind, postedAt, ...(quarterNo ? { quarterNo } : {}), ...(quarter ? { quarter } : {}), ...(endsAt ? { endsAt } : {}) }))
}

// ---------- monthly reports ----------
const MONTHS: [RegExp, number][] = [[/كانون الثاني|يناير/, 1], [/شباط|فبراير/, 2], [/اذار|مارس/, 3], [/نيسان|ابريل/, 4], [/ايار|مايو/, 5], [/حزيران|يونيو|يونيه/, 6],
  [/تموز|يوليو|يوليه/, 7], [/(?<![ء-ي])اب(?![ء-ي])|اغسطس/, 8], [/ايلول|سبتمبر/, 9], [/تشرين الاول|اكتوبر/, 10], [/تشرين الثاني|نوفمبر/, 11], [/كانون الاول|ديسمبر/, 12]]
export const MONTH_NAME = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول']
export const monthLabel = (m: string) => `${MONTH_NAME[Number(m.slice(5)) - 1] ?? m} ${m.slice(0, 4)}`

/** "YYYY-MM" named in a report's text: a month name with a year, else a mm/yyyy pair. */
export function detectMonth(raw: string): string | undefined {
  const t = normalize(raw)
  for (const [re, n] of MONTHS) { const m = new RegExp(`(?:${re.source})[^\\d\\n]{0,25}((?:19|20)\\d{2})`).exec(t); if (m) return `${m[1]}-${String(n).padStart(2, '0')}` }
  const m = /(?<!\d)(\d{1,2})\s*[\/\-]\s*((?:19|20)\d{2})(?!\d)/.exec(t)
  return m && Number(m[1]) >= 1 && Number(m[1]) <= 12 ? `${m[2]}-${m[1].padStart(2, '0')}` : undefined
}
/** The office whose town is named earliest in the text ("مكتب عزون" also matches plain "عزون"). */
export function detectOffice(raw: string, offices: string[]): string | undefined {
  const t = fold(raw)
  return offices.map(o => ({ o, at: t.indexOf(fold(o.replace(/^مكتب\s+/, ''))) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.o
}
/** For each row of the report, the number that stands with its label in the text; rows without a clear number are left out. */
export function suggestValues(raw: string, indicators: Indicator[]): Record<string, number> {
  const out: Record<string, number> = {}
  const lines = normalize(raw).split('\n').map(l => fold(l))
  for (const ind of indicators) {
    // Stems, so «المراجعون» in the form matches «المراجعين» in the scan.
    const words = fold(ind.label).split(/\s+/).filter(w => w.length > 1).map(w => w.replace(/^ال/, '').replace(/(ون|ين|ات|ان|ه)$/, '')).filter(w => w.length > 1)
    if (!words.length) continue
    const at = lines.findIndex(l => words.every(w => l.includes(w)))
    if (at < 0) continue
    // The number sits on the label's line, or alone on the next one when a table was read cell by cell.
    const next = lines.slice(at + 1).find(l => l !== '')
    const nums = lines[at].match(/\d[\d,.]*/g) ?? (next && /^\d[\d,.]*$/.test(next) ? [next] : null)
    if (nums) { const v = Number(nums[nums.length - 1].replace(/[,.](?=\d{3}\b)/g, '').replace(/,/g, '')); if (Number.isFinite(v)) out[ind.id] = v }
  }
  return out
}

/** One office's part of a scan that holds several offices' reports. */
export interface OfficePages { office: string; firstPage: number; lastPage: number; text: string }
/**
 * Divides the pages of a combined scan among the offices: a page that names an office opens that office's report, and the
 * pages after it that name none (the second page of the form) belong to it. Pages before any office is named are returned apart.
 */
export function groupPages(pages: string[], offices: string[]): { groups: OfficePages[]; orphan: number[] } {
  const groups: OfficePages[] = [], orphan: number[] = []
  pages.forEach((text, i) => {
    // The office is named in the form's heading; a town mentioned further down the page is only a remark.
    const office = detectOffice(text.slice(0, 250), offices); const cur = groups[groups.length - 1]
    if (office && office !== cur?.office) groups.push({ office, firstPage: i + 1, lastPage: i + 1, text })
    else if (cur) { cur.lastPage = i + 1; cur.text += '\n' + text }
    else orphan.push(i + 1)
  })
  return { groups, orphan }
}

/** What was read for one office and month, from the AI or from the device. */
export interface ReadReport { office: string; month: string; values: Record<string, number>; lists?: Record<string, string[][]>; extra?: { label: string; value: number }[]; notes?: string; written?: { label: string; text: string }[] }
/** Puts read figures into the register. A cell already filled is the user's own entry and is kept unless `overwrite` is asked. */
export function applyReport(db: Db, r: ReadReport, overwrite = false): { report: MonthlyReport; filled: number; kept: number } {
  let report = db.reports.find(x => x.office === r.office && x.month === r.month)
  if (!report) { report = { id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4), office: r.office, month: r.month, values: {}, files: [] }; db.reports.push(report) }
  let filled = 0, kept = 0
  for (const [k, v] of Object.entries(r.values)) { if (report.values[k] === undefined || (overwrite && report.values[k] !== v)) { report.values[k] = v; filled++ } else if (report.values[k] !== v) kept++ }
  if (r.notes && (!report.notes || overwrite)) report.notes = r.notes
  if (r.written?.length && (!report.written?.length || overwrite)) report.written = r.written
  for (const [k, rows] of Object.entries(r.lists ?? {})) { if (!rows.length) continue; report.lists ??= {}; if (!report.lists[k]?.length || overwrite) { report.lists[k] = rows; filled += rows.length } }
  return { report, filled, kept }
}
/** Rows the reports carry that the register does not have yet, with each office's figure, the same row spelled alike counted once. */
export function collectExtras(list: ReadReport[], indicators: Indicator[]): { label: string; cells: { office: string; month: string; value: number }[] }[] {
  const known = new Set(indicators.map(i => fold(i.label))), out = new Map<string, { label: string; cells: { office: string; month: string; value: number }[] }>()
  for (const r of list) for (const e of r.extra ?? []) {
    const key = fold(e.label); if (!key || known.has(key) || !Number.isFinite(e.value)) continue
    const row = out.get(key) ?? { label: e.label.trim(), cells: [] }; if (!row.cells.some(c => c.office === r.office && c.month === r.month)) row.cells.push({ office: r.office, month: r.month, value: e.value }); out.set(key, row)
  }
  return [...out.values()]
}
/** Adds a row to the report form and returns its id; an existing row of the same name is reused. */
export function addIndicator(db: Db, label: string): string {
  const name = label.trim(); const have = db.settings.indicators.find(i => fold(i.label) === fold(name)); if (have) return have.id
  const id = 'i' + Math.random().toString(36).slice(2, 9); db.settings.indicators.push({ id, label: name }); return id
}
/** Renames an office everywhere it is recorded, so its past reports stay with it. */
export function renameOffice(db: Db, from: string, to: string): boolean {
  const name = to.trim(); if (!name || name === from || db.settings.offices.includes(name)) return false
  db.settings.offices = db.settings.offices.map(o => (o === from ? name : o)); for (const r of db.reports) if (r.office === from) r.office = name
  return true
}

export const reportFor = (db: Db, office: string, month: string): MonthlyReport | undefined => db.reports.find(r => r.office === office && r.month === month)
/** indicator id → { per office, total } for one month. */
const numeric = (s: string) => /^\s*\d[\d,٬]*(?:\.\d+)?\s*$/.test(s)
/**
 * The month's entries for a list item, all offices together in the offices' order. An item whose every cell is a number (how many
 * transactions, how much in fees) is one line of sums; an item of named entries (a town's block and its area) keeps every entry.
 */
export function monthList(db: Db, month: string, ind: Indicator): string[][] {
  const width = ind.columns?.length ?? 0
  const rows = db.settings.offices.flatMap(o => reportFor(db, o, month)?.lists?.[ind.id] ?? []).map(r => Array.from({ length: width || r.length }, (_, i) => (r[i] ?? '').trim())).filter(r => r.some(Boolean))
  if (rows.length > 1 && rows.every(r => r.every(c => c === '' || numeric(c)))) return [Array.from({ length: rows[0].length }, (_, i) => String(Math.round(rows.reduce((a, r) => a + Number((r[i] || '0').replace(/[,٬]/g, '')), 0) * 1000) / 1000))]
  return rows
}
/** Indicators that take one figure per office: the rows of the monthly grid. */
export const valueItems = (db: Db) => db.settings.indicators.filter(i => i.kind !== 'list')

export function monthTable(db: Db, month: string) {
  return valueItems(db).map(ind => {
    const cells = db.settings.offices.map(o => reportFor(db, o, month)?.values[ind.id])
    return { ind, cells, total: cells.reduce<number>((a, v) => a + (v ?? 0), 0) }
  })
}
/** indicator × 12 months for a year, for one office or (office = '') all of them summed. */
export function yearTable(db: Db, year: string, office = '') {
  return valueItems(db).map(ind => {
    const months = Array.from({ length: 12 }, (_, i) => {
      const m = `${year}-${String(i + 1).padStart(2, '0')}`
      const list = db.reports.filter(r => r.month === m && (!office || r.office === office))
      return list.some(r => r.values[ind.id] !== undefined) ? list.reduce((a, r) => a + (r.values[ind.id] ?? 0), 0) : undefined
    })
    return { ind, months, total: months.reduce<number>((a, v) => a + (v ?? 0), 0) }
  })
}
/** Offices that have not sent their report for the month. */
export const missingOffices = (db: Db, month: string) => db.settings.offices.filter(o => !reportFor(db, o, month))

const cell = (v: unknown) => { const s = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
const csv = (rows: unknown[][]) => '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n')
export const monthCsv = (db: Db, month: string) => csv([['البند', ...db.settings.offices, 'المجموع'], ...monthTable(db, month).map(r => [r.ind.label, ...r.cells.map(c => c ?? ''), r.total])])
export const yearCsv = (db: Db, year: string, office = '') => csv([['البند', ...MONTH_NAME, 'المجموع'], ...yearTable(db, year, office).map(r => [r.ind.label, ...r.months.map(c => c ?? ''), r.total])])
export const postingsCsv = (list: Posting[], days: number) => csv([['البلدة', 'رقم الحوض', 'اسم الحوض', 'رقم الحي', 'اسم الحي', 'النوع', 'تاريخ التعليق', 'نهاية مدة الاعتراض', 'المصدر', 'الرابط', 'ملاحظات'],
  ...list.map(p => [p.locality, p.blockNo, p.blockName, p.quarterNo, p.quarter, POSTING[p.kind], p.postedAt, objectionEnds(p, days), SOURCE_OF[p.source], p.link, p.notes])])

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** The department's monthly report as a document Word opens and edits (HTML in a .doc file). */
export function monthWord(db: Db, month: string): string {
  const o = db.settings.office, rows = monthTable(db, month), missing = missingOffices(db, month)
  const th = (s: string) => `<th style="border:1px solid #000;padding:4pt 6pt;background:#eee">${esc(s)}</th>`, td = (s: string | number) => `<td style="border:1px solid #000;padding:4pt 6pt;text-align:center">${esc(String(s))}</td>`
  const officeNotes = db.settings.offices.map(of => ({ of, n: reportFor(db, of, month)?.notes?.trim() })).filter(x => x.n)
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>التقرير الشهري ${esc(monthLabel(month))}</title>
<style>body{font-family:"Simplified Arabic","Arial";font-size:14pt;direction:rtl}h1,h2{text-align:center}table{border-collapse:collapse;width:100%}p{line-height:1.8}</style></head>
<body dir="rtl">${o.authority ? `<p style="text-align:center"><b>${esc(o.authority)}</b></p>` : ''}<h2>${esc(o.name)}</h2><h1>التقرير الشهري — ${esc(monthLabel(month))}</h1>
<table><tr>${th('البند')}${db.settings.offices.map(th).join('')}${th('المجموع')}</tr>
${rows.map(r => `<tr><td style="border:1px solid #000;padding:4pt 6pt">${esc(r.ind.label)}</td>${r.cells.map(c => td(c ?? '—')).join('')}<td style="border:1px solid #000;padding:4pt 6pt;text-align:center"><b>${r.total}</b></td></tr>`).join('\n')}</table>
${missing.length ? `<p><b>مكاتب لم يرد تقريرها:</b> ${esc(missing.join('، '))}</p>` : ''}
${officeNotes.length ? `<h3>ملاحظات المكاتب</h3>${officeNotes.map(x => `<p><b>${esc(x.of)}:</b> ${esc(x.n!)}</p>`).join('')}` : ''}
<h3>ملاحظات الدائرة</h3>${(db.monthNotes[month] ?? '').split('\n').map(l => `<p>${esc(l) || '&nbsp;'}</p>`).join('')}
<br><br><table style="width:40%;margin-right:60%;border:0"><tr><td style="text-align:center;border:0"><b>${esc(o.signatory || '')}</b><br>${esc(o.title || 'مدير الدائرة')}</td></tr></table></body></html>`
}
