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

export type Level = 'exact' | 'likely'
const within = (hay: string[], needle: string[]) => { for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((t, j) => hay[i + j] === t)) return true; return false }
/** How many of `needle`, in order, are found in `hay`. */
const inOrder = (hay: string[], needle: string[]) => { let at = 0, n = 0; for (const t of needle) { const i = hay.indexOf(t, at); if (i >= 0) { n++; at = i + 1 } } return n }

/**
 * Does this line of text name this person?
 * exact: the whole name as written, or the identity number. likely: a shorter or longer form of the same name
 * (first, father's and family name agree and at most one other name is missing), or a two-part name, which many people share.
 */
export function matchLine(s: Pick<Seizure, 'name' | 'idNo'>, line: string): Level | null {
  const id = s.idNo?.replace(/\D/g, '')
  if (id && id.length >= 7 && clean(line).replace(/[^\d]+/g, ' ').split(' ').includes(id)) return 'exact'
  const want = nameTokens(s.name), have = nameTokens(line)
  if (want.length < 2 || have.length < 2) return null
  if (within(have, want)) return want.length >= 3 ? 'exact' : 'likely'
  if (want.length >= 3) {
    const first = have.indexOf(want[0]); const last = have.lastIndexOf(want[want.length - 1])
    if (first >= 0 && last > first && last - first <= want.length && have[first + 1] === want[1] && inOrder(have.slice(first, last + 1), want) >= want.length - 1) return 'likely'
    // The list gives a shorter form (three names) of a longer recorded name (four).
    if (have.length >= 3 && have.length <= 6) for (let i = 0; i + 3 <= have.length; i++) for (let n = Math.min(have.length - i, want.length - 1); n >= 3; n--) {
      const part = have.slice(i, i + n)
      if (part[0] === want[0] && part[1] === want[1] && part[n - 1] === want[want.length - 1] && inOrder(want, part) === n) return 'likely'
    }
  }
  return null
}

export interface Line { where: string; text: string }
export interface Hit { seizure: Seizure; level: Level; where: string; text: string }
/** Every line that names someone under a seizure still in force; the surest matches first. */
export function checkLines(seizures: Seizure[], lines: Line[]): Hit[] {
  const out: Hit[] = []
  for (const s of seizures) { if (s.lifted) continue; for (const l of lines) { const level = matchLine(s, l.text); if (level) out.push({ seizure: s, level, where: l.where, text: l.text.trim().slice(0, 160) }) } }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'exact' ? -1 : 1))
}

/** People already in the app (owners, heirs) who are named in a seizure still in force. */
export function seizedPersons(db: Db): Map<string, { seizure: Seizure; level: Level }> {
  const m = new Map<string, { seizure: Seizure; level: Level }>()
  for (const p of db.persons) for (const s of db.seizures) { if (s.lifted || !p.name.trim()) continue; const level = matchLine(s, p.name); if (level && (!m.has(p.id) || level === 'exact')) m.set(p.id, { seizure: s, level }) }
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
