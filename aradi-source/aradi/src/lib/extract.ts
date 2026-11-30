import type { DocKind, DocSource } from './types'

export interface Extracted {
  kind?: DocKind; source?: DocSource; sourceName?: string; number?: string; date?: string; nextHearing?: string
  subject?: string; locality?: string; blockNo?: string; parcelNo?: string
  /** The date of the session already held, which the paper reports on. */
  heldOn?: string
  /** The paper wants the reply in hand before the coming session. */
  beforeHearing?: boolean
}

export const normalize = (text: string) => fold(clean(text))
/** Digits, marks and spacing only: safe to show back to the user. */
export function clean(text: string): string {
  return text
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[ً-ْٰـ]/g, '').replace(/[‎‏‪-‮]/g, '').replace(/[ \t ]+/g, ' ')
}
/** Letter variants unified one-for-one, so positions in the folded text match the clean text. */
const fold = (text: string) => text.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')

const KINDS: [DocKind, RegExp][] = [
  ['urgent', /طلب(?:ات)? مستعجل|الطلب المستعجل|مستعجل(?:ة)?/],
  ['objection', /اعتراض/],
  ['annotation', /مشروحات|المشروحات|مشروحاتكم/],
  ['decision', /(?<![\u0621-\u064A])(?:ال)?(?:قرار|حكم)(?![\u0621-\u064A])/],
]
const SOURCES: [DocSource, RegExp][] = [
  ['settlement', /محكم[ةه] (?:ال)?تسوي[ةه]/],
  ['firstInstance', /محكم[ةه] (?:ال)?بداي[ةه]/],
  ['magistrate', /محكم[ةه] (?:ال)?صلح/],
]
const NUM = String.raw`(\d{1,6}\s*[\/\\-]\s*\d{2,4}(?:\s*[\/\\-]\s*\d{1,4})?|\d{1,6})`

function isoDate(d: string, m: string, y: string): string | undefined {
  let year = Number(y); if (y.length === 2) year += 2000
  const day = Number(d), month = Number(m)
  if (!(day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900 && year <= 2100)) return undefined
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
/** All dates in the text with their position; accepts 5/3/2026, 05-03-2026, 2026/3/5. */
export function findDates(text: string): { iso: string; at: number }[] {
  const out: { iso: string; at: number }[] = []
  for (const m of text.matchAll(/(?<!\d)(\d{1,4})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,4})(?!\d)/g)) {
    const iso = m[1].length === 4 ? (m[3].length <= 2 ? isoDate(m[3], m[2], m[1]) : undefined) : m[1].length <= 2 && (m[3].length === 4 || m[3].length === 2) ? isoDate(m[1], m[2], m[3]) : undefined
    if (iso) out.push({ iso, at: m.index })
  }
  return out
}

/** Best-effort reading of a court paper. Every field is a suggestion the user confirms; nothing found means nothing set. */
export function extract(raw: string): Extracted {
  const shown = clean(raw), t = fold(shown)
  /** The matched group as the paper spells it, not as folded for matching. */
  const original = (m: RegExpExecArray | null, group = 1) => { if (!m || m[group] === undefined) return undefined; const at = m.index + m[0].lastIndexOf(m[group]); return shown.slice(at, at + m[group].length).trim() }
  const out: Extracted = {}
  // The earliest mention wins: the heading names the paper, later text only refers to others.
  let best = Infinity
  for (const [kind, re] of KINDS) { const i = t.search(re); if (i >= 0 && i < best) { best = i; out.kind = kind } }
  if (/طلب(?:ات)? مستعجل|الطلب المستعجل/.test(t.slice(0, 600))) out.kind = 'urgent'
  for (const [source, re] of SOURCES) { const m = re.exec(t); if (m && (!out.source || m.index < t.search(SOURCES.find(s => s[0] === out.source)![1]))) out.source = source }
  const court = /محكم[ةه] [^\n,،.:]{3,40}/.exec(t)
  if (court) out.sourceName = original(court, 0)

  const label = out.kind === 'objection' ? 'اعتراض' : out.kind === 'urgent' ? 'طلب' : out.kind === 'decision' ? 'قرار' : ''
  const tries = [
    label && new RegExp(String.raw`${label}\s*(?:رقم|\(?رقم\)?)?\s*[:.]?\s*[()]?\s*${NUM}`),
    label && new RegExp(String.raw`رقم\s*(?:ال)?${label}\s*[:.]?\s*[()]?\s*${NUM}`),
    new RegExp(String.raw`(?:دعوى|قضي[ةه]|ملف|طلب|اعتراض)\s*(?:مستعجل\s*)?(?:رقم)?\s*[:.]?\s*[()]?\s*${NUM}`),
    new RegExp(String.raw`(?<!(?:قطع[ةه]|حوض)\s)(?:الرقم|رقم)\s*[:.]?\s*[()]?\s*${NUM}`),
  ].filter(Boolean) as RegExp[]
  for (const re of tries) { const m = re.exec(t); if (m) { out.number = m[1].replace(/\s+/g, '').replace(/[\\-]/g, '/'); break } }

  const dates = findDates(t)
  const near = (re: RegExp) => { const m = re.exec(t); if (!m) return undefined; return dates.find(d => d.at >= m.index && d.at - m.index < 140)?.iso }
  /** The first date within `reach` characters after any match of `re`, skipping dates already taken. */
  const after = (re: RegExp, reach = 90, taken: (string | undefined)[] = []) => { for (const m of t.matchAll(new RegExp(re.source, 'g'))) { const end = m.index + m[0].length; const d = dates.find(d => d.at >= end - 1 && d.at - end < reach && !taken.includes(d.iso)); if (d) return d.iso } return undefined }
  // A session that was HELD is reported in the past ("المنعقدة بتاريخ"); the one still TO COME is "المقررة / القادمة / موعد الجلسة / تأجيل إلى".
  out.heldOn = after(/(?:المنعقد[ةه]?|التي (?:عقدت|انعقدت)|المنعقده|عقدت (?:الجلس[ةه] )?|في جلس[ةه] (?:يوم )?(?![^\n]{0,25}(?:القادم|المقرر|المعين|المحدد)))/, 60)
  out.nextHearing = after(/(?:موعد الجلس[ةه]|الجلس[ةه] القادم[ةه]|الجلس[ةه] المقبل[ةه]|(?:الجلس[ةه] )?(?:المقرر[ةه]?|المعين[ةه]?|المحدد[ةه]?)|تاجيل[^\n]{0,40}?(?:الي|ليوم|لتاريخ|لجلس[ةه])|رفع الجلس[ةه][^\n]{0,20}?(?:الي|ليوم)|لجلس[ةه] (?:يوم )?|ليوم)/, 90, [out.heldOn])
  out.date = after(/(?<![ء-ي])(?:التاريخ|حرر|تحريرا)(?![ء-ي])/, 60) ?? dates.find(d => d.iso !== out.nextHearing && d.iso !== out.heldOn)?.iso
  // With no wording to go by, a "session" date later than the paper's own date is the coming one.
  if (!out.nextHearing) { const loose = after(/جلس[ةه]|موعد/, 140, [out.heldOn, out.date]); if (loose && (!out.date || loose > out.date)) out.nextHearing = loose }
  if (out.nextHearing && out.date && out.nextHearing <= out.date) out.nextHearing = dates.map(d => d.iso).filter(d => d > out.date! && d !== out.heldOn).sort()[0]
  if (out.heldOn && out.nextHearing && out.heldOn >= out.nextHearing) delete out.heldOn
  if (/قبل (?:موعد |تاريخ )?(?:ال)?جلس[ةه]|قبل الموعد/.test(t)) out.beforeHearing = true

  out.blockNo = /حوض\s*(?:رقم)?\s*[:.]?\s*[()]?\s*(\d{1,5})/.exec(t)?.[1]
  out.parcelNo = /قطع[ةه]\s*(?:رقم)?\s*[:.]?\s*[()]?\s*(\d{1,5})/.exec(t)?.[1]
  out.locality = original(/(?:اراضي|قري[ةه]|بلد[ةه]|مدين[ةه])\s+([ء-ي]{2,})/.exec(t))
  const subject = /الموضوع\s*[:\-–]\s*([^\n]{4,120})/.exec(t)
  if (subject) out.subject = original(subject)
  for (const k of Object.keys(out) as (keyof Extracted)[]) if (out[k] === undefined) delete out[k]
  return out
}
