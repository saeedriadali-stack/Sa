import type { Db, Doc, DocKind, DocSource } from './types'

export const KIND: Record<DocKind, string> = { objection: 'اعتراض', annotation: 'مشروحات', decision: 'قرار', urgent: 'طلب مستعجل', letter: 'كتاب' }
export const KIND_PLURAL: Record<DocKind, string> = { objection: 'الاعتراضات', annotation: 'المشروحات', decision: 'القرارات', urgent: 'الطلبات المستعجلة', letter: 'كتب أخرى' }
export const KIND_ICON: Record<DocKind, string> = { objection: '⚖️', annotation: '📝', decision: '🔨', urgent: '⏱️', letter: '✉️' }
export const KIND_ORDER = Object.keys(KIND) as DocKind[]
export const SOURCE: Record<DocSource, string> = { settlement: 'محكمة تسوية قلقيلية', firstInstance: 'محكمة بداية قلقيلية', magistrate: 'محكمة صلح قلقيلية', other: 'جهة أخرى' }
export const SOURCE_ORDER = Object.keys(SOURCE) as DocSource[]

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)

export const nextSerial = (db: Db, kind: DocKind) => Math.max(0, ...db.docs.filter(d => d.kind === kind).map(d => d.serial)) + 1
/** "اعتراض رقم 45/2025" when the paper has a number, else our own running number for its kind. */
export const docTitle = (d: Doc) => (d.number ? `${KIND[d.kind]} رقم ${d.number}` : `${KIND[d.kind]} — أرشيف ${d.serial}`)
export const sourceLabel = (d: Doc) => (d.source === 'other' ? d.sourceName || SOURCE.other : SOURCE[d.source])

export type Status = 'replied' | 'overdue' | 'soon' | 'pending' | 'none'
export const STATUS: Record<Status, string> = { replied: 'تم الرد', overdue: 'متأخر', soon: 'يستحق قريباً', pending: 'بانتظار الرد', none: 'لا يحتاج رداً' }
/** `soon` = due within three days. A paper with no due date is plain pending, never overdue. */
export function statusOf(d: Doc, now = today()): Status {
  if (d.replied) return 'replied'
  if (!d.needsReply) return 'none'
  if (!d.replyDue) return 'pending'
  const left = daysBetween(now, d.replyDue)
  return left < 0 ? 'overdue' : left <= 3 ? 'soon' : 'pending'
}
export function dueText(d: Doc, now = today()): string {
  if (!d.replyDue) return 'بلا موعد محدد'
  const left = daysBetween(now, d.replyDue)
  return left < 0 ? `تأخر ${-left} يوم` : left === 0 ? 'اليوم' : left === 1 ? 'غداً' : `بعد ${left} يوم`
}
export interface AgendaItem { date: string; what: 'reply' | 'hearing'; doc: Doc }
/** Every open date in one list: reply deadlines of unanswered papers and hearings still to come, earliest first. */
export function agenda(db: Db, now = today()): AgendaItem[] {
  const out: AgendaItem[] = []
  for (const doc of db.docs) {
    if (doc.needsReply && !doc.replied && doc.replyDue) out.push({ date: doc.replyDue, what: 'reply', doc })
    if (doc.nextHearing && doc.nextHearing >= now) out.push({ date: doc.nextHearing, what: 'hearing', doc })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.what === 'reply' ? -1 : 1))
}
export type Bucket = 'late' | 'today' | 'week' | 'later'
export const BUCKET: Record<Bucket, string> = { late: 'متأخر', today: 'اليوم', week: 'خلال سبعة أيام', later: 'لاحقاً' }
export function bucketOf(date: string, now = today()): Bucket {
  const left = daysBetween(now, date)
  return left < 0 ? 'late' : left === 0 ? 'today' : left <= 7 ? 'week' : 'later'
}
/** The session took place: move it into the log and clear the upcoming date. */
export function holdHearing(d: Doc, note?: string) {
  if (!d.nextHearing) return
  d.hearings = [...(d.hearings ?? []), { date: d.nextHearing, note: note?.trim() || undefined }].sort((a, b) => a.date.localeCompare(b.date))
  d.nextHearing = undefined
}

const cell = (v: unknown) => { const s = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
/** The incoming register, newest first, for Excel. */
export function docsCsv(db: Db, now = today()): string {
  const head = ['النوع', 'الرقم', 'رقم الأرشيف', 'الجهة', 'تاريخ الكتاب', 'تاريخ الورود', 'الموضوع', 'الأطراف', 'البلدة', 'الحوض', 'القطعة', 'موعد الرد', 'الحالة', 'تاريخ الرد', 'رقم الصادر', 'الجلسة القادمة']
  const rows = [...db.docs].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).map(d => [KIND[d.kind], d.number, d.serial, sourceLabel(d), d.date, d.receivedAt, d.subject, d.parties, d.locality, d.blockNo, d.parcelNo, d.replyDue, STATUS[statusOf(d, now)], d.repliedAt, d.outNumber, d.nextHearing])
  return '\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')
}

export const upcomingHearings = (db: Db, now = today()) =>
  db.docs.filter(d => d.nextHearing && d.nextHearing >= now).sort((a, b) => a.nextHearing!.localeCompare(b.nextHearing!))
