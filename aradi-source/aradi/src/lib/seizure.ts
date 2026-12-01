// Seizure orders (حجوزات) on people's property, and checking a list of names against them.
import { clean } from './extract'
import type { Db, Seizure } from './types'

const TITLES = new Set(['السيد', 'السيده', 'الحاج', 'الحاجه', 'المرحوم', 'المرحومه', 'المدعو', 'المدعوه', 'الدكتور', 'المهندس', 'بن', 'ابن', 'بنت'])
/** A name reduced to what two spellings of it share: no marks, no hamza or ta-marbuta variants, no titles. */
export function nameTokens(name: string): string[] {
  const s = clean(name).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^ء-ي0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/(^| )عبد (?=\S)/g, '$1عبد').replace(/(^| )(ابو|ام) (?=\S)/g, '$1$2')
  return s.split(' ').filter(t => t && !TITLES.has(t))
}

/** How closely a line names a person under seizure: the whole recorded name, three of its names, or two. */
export type Level = 'exact' | 'three' | 'two'
export const LEVEL: Record<Level, string> = { exact: 'تطابق تام', three: 'تشابه في 3 أسماء', two: 'تشابه في اسمين' }
/** Red for a full match, orange for three names, yellow for two. */
export const LEVEL_CLASS: Record<Level, string> = { exact: 'm-red', three: 'm-orange', two: 'm-yellow' }
const RANK: Record<Level, number> = { exact: 0, three: 1, two: 2 }

/** The most names of `want` found, in their order, among any stretch of the line about as long as a full name. */
function namesShared(want: string[], have: string[]): number {
  let best = 0; const span = want.length + 2
  for (let at = 0; at < have.length; at++) {
    if (!want.includes(have[at])) continue
    // Longest run of the recorded names met in order inside this stretch: the names of one person sit together.
    const part = have.slice(at, at + span); const lcs = Array(want.length + 1).fill(0)
    for (const h of part) for (let k = want.length; k >= 1; k--) if (want[k - 1] === h) lcs[k] = Math.max(lcs[k], Math.max(...lcs.slice(0, k)) + 1)
    best = Math.max(best, ...lcs)
  }
  return best
}

/**
 * Does this line of text name this person?
 * exact (red): the identity number, or every name of the recorded name (three or more) in order. three (orange): three of the
 * names agree in order, as with a shorter form of the name or a close relative. two (yellow): two names agree, which many
 * unrelated people share, so it is only a pointer to look.
 */
export function matchLine(s: Pick<Seizure, 'name' | 'idNo'>, line: string): Level | null {
  const id = s.idNo?.replace(/\D/g, '')
  if (id && id.length >= 7 && clean(line).replace(/[^\d]+/g, ' ').split(' ').includes(id)) return 'exact'
  const want = nameTokens(s.name), have = nameTokens(line)
  if (want.length < 2 || have.length < 2) return null
  const n = namesShared(want, have)
  return n >= 3 && n === want.length ? 'exact' : n >= 3 ? 'three' : n === 2 ? 'two' : null
}

export interface Line { where: string; text: string }
export interface Hit { seizure: Seizure; level: Level; where: string; text: string }
/** Every line that names someone under a seizure still in force; the surest matches first. */
export function checkLines(seizures: Seizure[], lines: Line[]): Hit[] {
  const out: Hit[] = []
  for (const s of seizures) { if (s.lifted) continue; for (const l of lines) { const level = matchLine(s, l.text); if (level) out.push({ seizure: s, level, where: l.where, text: l.text.trim().slice(0, 160) }) } }
  return out.sort((a, b) => RANK[a.level] - RANK[b.level])
}

/** People already in the app (owners, heirs) who are named in a seizure still in force. */
export function seizedPersons(db: Db): Map<string, { seizure: Seizure; level: Level }> {
  const m = new Map<string, { seizure: Seizure; level: Level }>()
  for (const p of db.persons) for (const s of db.seizures) { if (s.lifted || !p.name.trim()) continue; const level = matchLine(s, p.name); if (level && (!m.has(p.id) || RANK[level] < RANK[m.get(p.id)!.level])) m.set(p.id, { seizure: s, level }) }
  return m
}

const STOP = /^(?:من|حامل|حامله|هويه|هوية|رقم|وذلك|بموجب|سكان|والمقيم|المقيم|في|لدى|لصالح|بمبلغ|وحتي|حتى|والبالغ|ذات|صاحب|بصفته|وعنوانه|عنوانه|و)$/
/** Names that a seizure letter read on the device seems to be about. A starting point for the user to correct, never saved unseen. */
export function namesFromText(raw: string): { name: string; idNo?: string }[] {
  const text = clean(raw).replace(/\n+/g, ' \n ')
  const out: { name: string; idNo?: string }[] = []
  const re = /(?:المحجوز عليه(?:ما|م|ا)?|المحكوم عليه(?:ما|م|ا)?|المنفذ ضده(?:ما|م|ا)?|المدعى عليه(?:ما|م|ا)?|المدين(?:ين|ه|ة)?|المدعوه?|على (?:اموال|أموال|املاك|أملاك)(?: وممتلكات)?)\s*[:\/\-]*\s*((?:[ء-ي]+[ ]?){2,8})/g
  for (let m; (m = re.exec(text));) {
    const words: string[] = []
    for (const w of m[1].trim().split(' ')) { if (STOP.test(w) || words.length >= 5) break; words.push(w) }
    while (words.length && /^(?:المدعو|المدعوه|السيد|السيده)$/.test(words[0])) words.shift()
    if (words.length < 2) continue
    const name = words.join(' '); const id = /هوي[ةه][^\d\n]{0,12}(\d{9})/.exec(text.slice(m.index, m.index + 220))?.[1]
    if (!out.some(o => nameTokens(o.name).join(' ') === nameTokens(name).join(' '))) out.push({ name, idNo: id })
  }
  return out
}

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
export const seizuresCsv = (list: Seizure[]) => '﻿' + [['الاسم', 'رقم الهوية', 'رقم الكتاب', 'تاريخه', 'الجهة', 'المبلغ', 'الحالة', 'ملاحظات'], ...list.map(s => [s.name, s.idNo ?? '', s.number ?? '', s.date ?? '', s.source ?? '', s.amount ?? '', s.lifted ? 'رُفع' : 'قائم', s.notes ?? ''])].map(r => r.map(cell).join(',')).join('\n')

type Col = 'name' | 'idNo' | 'number' | 'date' | 'source' | 'amount' | 'notes'
const HEADS: [Col, RegExp][] = [
  // A heading is tested in this order: «تاريخ الكتاب» is a date, not the letter's number.
  ['date', /تاريخ/], ['idNo', /هوي[هة]|الرقم الوطني|رقم وطني|رقم الاثبات/], ['number', /رقم (?:ال)?(?:كتاب|قرار|قضي[هة]|ملف|حجز|دعوى)|^(?:ال)?كتاب$/], ['amount', /مبلغ|قيم[هة]/],
  ['source', /جه[هة]|مصدر|محكم[هة]|دائر[هة]/], ['notes', /ملاحظ/], ['name', /اسم|المحجوز|المدين|المحكوم/],
]
const fix = (s: string) => clean(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').trim()
/** A date typed in a sheet (15/11/2026, 2026-11-15) or kept as Excel's day count, as YYYY-MM-DD. */
function sheetDate(v: string): string | undefined {
  const t = clean(v).trim(); if (/^\d{5}(?:\.\d+)?$/.test(t)) { const n = Number(t); if (n > 20000 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000).toISOString().slice(0, 10) }
  const iso = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(t); if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const dmy = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(t); return dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : undefined
}
export type SeizureRow = Pick<Seizure, 'name' | 'idNo' | 'number' | 'date' | 'source' | 'amount' | 'notes'>
/**
 * The people listed in a sheet. Columns are known by their headings (الاسم، رقم الهوية، رقم الكتاب، التاريخ، الجهة، المبلغ، ملاحظات);
 * without headings the name is the column of words and the identity number the column of long numbers. A name spread over
 * several columns (الاسم الأول، اسم الأب…) is joined, and any other column is kept in the notes under its heading.
 */
export function seizuresFromRows(rows: string[][]): { list: SeizureRow[]; skipped: number; headed: boolean } {
  // The headings row is the one, near the top, where the most cells read as column headings; a sheet's title line reads as one at most.
  const asHead = (r: string[]) => (r.some(c => /\d{7}/.test(c)) ? 0 : r.filter(c => c && HEADS.some(([, re]) => re.test(fix(c)))).length)
  const tops = rows.slice(0, 8).map(asHead); const most = Math.max(0, ...tops); let head = most >= 2 ? tops.indexOf(most) : -1
  if (head < 0) head = rows.slice(0, 8).findIndex(r => r.filter(Boolean).length === 1 && /^(?:ال)?اسم/.test(fix(r.find(Boolean)!)))
  const headed = head >= 0; const cols = new Map<number, Col>(); const names: number[] = []; const titles: string[] = headed ? rows[head] : []
  if (headed) rows[head].forEach((c, i) => { const t = fix(c); if (!t) return; const k = HEADS.find(([, re]) => re.test(t))?.[0]; if (k === 'name') names.push(i); else if (k && ![...cols.values()].includes(k)) cols.set(i, k) })
  else {
    const body = rows.slice(0, 40), width = Math.max(0, ...body.map(r => r.length))
    const score = (i: number, test: (c: string) => boolean) => body.filter(r => test(r[i] ?? '')).length
    let nameAt = -1, idAt = -1, bestN = 0, bestI = 0
    for (let i = 0; i < width; i++) { const n = score(i, c => nameTokens(c).length >= 2 && !/\d/.test(c)), d = score(i, c => /^\d{7,10}$/.test(clean(c).trim())); if (n > bestN) { bestN = n; nameAt = i } if (d > bestI) { bestI = d; idAt = i } }
    if (nameAt >= 0) names.push(nameAt); if (idAt >= 0) cols.set(idAt, 'idNo')
  }
  const list: SeizureRow[] = []; let skipped = 0
  for (const r of rows.slice(headed ? head + 1 : 0)) {
    const name = names.map(i => r[i] ?? '').join(' ').replace(/\s+/g, ' ').trim()
    if (nameTokens(name).length < 2 || /\d{4}/.test(name)) { if (r.some(Boolean)) skipped++; continue }
    const x: SeizureRow = { name }; const extra: string[] = []
    r.forEach((c, i) => { if (!c || names.includes(i)) return; const k = cols.get(i)
      if (k === 'idNo') { const d = clean(c).replace(/\D/g, ''); if (d.length >= 7) x.idNo = d; else extra.push(`${titles[i] || 'هوية'}: ${c}`) }
      else if (k === 'date') { const d = sheetDate(c); if (d) x.date = d; else extra.push(`${titles[i] || 'تاريخ'}: ${c}`) }
      else if (k === 'notes') extra.unshift(c)
      else if (k) x[k] = c
      else if (!/^\d{1,4}$/.test(c) || titles[i]) { if (!/^(?:م|ت|الرقم|رقم|#|no\.?)$/i.test(fix(titles[i] ?? ''))) extra.push(titles[i] ? `${titles[i]}: ${c}` : c) } })
    if (extra.length) x.notes = extra.join(' — ')
    list.push(x)
  }
  return { list, skipped, headed }
}
/**
 * True when the register already holds this very seizure: the same person (by identity number, else by name) under the same
 * letter. A second letter against the same person, with another number, is another seizure and is kept.
 */
export function alreadyListed(list: Seizure[], x: SeizureRow): boolean {
  const name = nameTokens(x.name).join(' ')
  return list.some(s => (x.idNo && s.idNo ? s.idNo === x.idNo : nameTokens(s.name).join(' ') === name) && (!s.number || !x.number || s.number === x.number))
}
