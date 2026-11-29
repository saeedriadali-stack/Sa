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
export const upcomingHearings = (db: Db, now = today()) =>
  db.docs.filter(d => d.nextHearing && d.nextHearing >= now).sort((a, b) => a.nextHearing!.localeCompare(b.nextHearing!))
