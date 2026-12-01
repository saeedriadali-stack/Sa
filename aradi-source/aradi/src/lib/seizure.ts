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
