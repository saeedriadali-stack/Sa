import { aiOn } from './lib/aikey'
import { addDays, nextSerial, today } from './lib/archive'
import { extract } from './lib/extract'
import { putFile } from './lib/files'
import { uid } from './lib/store'
import type { Db, Doc, DocKind } from './lib/types'

export const defaultDue = (db: Db, kind: DocKind, receivedAt: string) => addDays(receivedAt, db.settings.replyDays[kind] ?? 7)

export function blankDoc(db: Db, x: Partial<Doc> = {}): Doc {
  const kind = x.kind ?? 'letter', receivedAt = x.receivedAt ?? today()
  const needsReply = x.needsReply ?? kind !== 'decision'
  return { id: uid(), source: 'settlement', replied: false, files: [], ...x, kind, receivedAt, needsReply, serial: nextSerial(db, kind), replyDue: needsReply ? defaultDue(db, kind, receivedAt) : undefined }
}

/**
 * When the reply is due. A date the paper itself sets wins; a reply wanted before the coming session (always so for مشروحات)
 * is due the day before it, if that is sooner than the usual allowance.
 */
export function replyDeadline(doc: Doc, hint: { replyBy?: string; beforeHearing?: boolean } = {}): string | undefined {
  if (!doc.needsReply) return undefined
  if (hint.replyBy) return hint.replyBy
  const eve = doc.nextHearing && (hint.beforeHearing || doc.kind === 'annotation') ? addDays(doc.nextHearing, -1) : undefined
  return eve && (!doc.replyDue || eve < doc.replyDue) ? eve : doc.replyDue
}

/**
 * Archives a file that may hold several letters scanned together. With the AI on, a PDF of more than one page is first
 * divided into its letters, each kept with its own attachments as its own file and record; anything else is one record.
 */
export async function ingestAll(db: Db, file: File, onProgress: (m: string, f?: number) => void): Promise<{ doc: Doc; problem?: string }[]> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  let parts: File[] = [file]; let plan: import('./lib/pdfsplit').LetterPlan[] | null = null; let splitProblem: string | undefined
  if (aiOn() && isPdf) try {
    const { pageCount, planLetters, splitPdf } = await import('./lib/pdfsplit'); const pages = await pageCount(file)
    if (pages > 1) {
      onProgress('البحث عن حدود الكتب في الملف…')
      const ai = await import('./lib/ai'); plan = planLetters(await ai.splitLetters(file, pages), pages)
      if (plan && plan.length > 1) parts = await splitPdf(file, plan); else plan = null
    }
  } catch (e) { plan = null; parts = [file]; splitProblem = `تعذّر فصل الكتب (${e instanceof Error ? e.message : String(e)})، فأُرشف الملف كتاباً واحداً.` }
  const out: { doc: Doc; problem?: string }[] = []; let current = db
  for (const [i, part] of parts.entries()) {
    const prefix = parts.length > 1 ? `كتاب ${i + 1} من ${parts.length}: ` : ''
    const r = await ingest(current, part, (m, f) => onProgress(prefix + m, f))
    if (plan) {
      const l = plan[i]; const twin = current.docs.find(d => d.number && d.number === r.doc.number && d.source === r.doc.source)
      r.doc.notes = [`مفصول من الملف «${file.name}»: ${l.lastPage > l.firstPage ? `الصفحات ${l.firstPage}–${l.lastPage}` : `الصفحة ${l.firstPage}`}.`, l.attachmentsFrom ? `مرفقاته من الصفحة ${l.attachmentsFrom - l.firstPage + 1} في ملفه (${l.lastPage - l.attachmentsFrom + 1} صفحة).` : 'بلا مرفقات.',
        twin ? `في الأرشيف كتاب آخر بالرقم نفسه ${twin.number} (${twin.date ?? twin.receivedAt}).` : ''].filter(Boolean).join(' ')
    }
    if (i === 0 && splitProblem) r.problem = [splitProblem, r.problem].filter(Boolean).join(' ')
    out.push(r); current = { ...current, docs: [...current.docs, r.doc] }
  }
  return out
}

/** Store the file, read it, and turn what was read into a draft record. A file that cannot be read is still archived. */
export async function ingest(db: Db, file: File, onProgress: (m: string, f?: number) => void): Promise<{ doc: Doc; problem?: string }> {
  const fileId = uid()
  await putFile(fileId, file)
  let text = '', problem: string | undefined, fromAi: Partial<Doc> | undefined
  if (aiOn()) {
    try {
      onProgress('القراءة بالذكاء الاصطناعي…')
      const ai = await import('./lib/ai')
      fromAi = ai.docFromAi(await ai.readDocument(file, onProgress)); text = fromAi.text ?? ''
    } catch (e) { problem = `${e instanceof Error ? e.message : String(e)} قُرئ الملف على الجهاز بدلاً من ذلك.` }
  }
  if (!fromAi) try {
    const { readFile } = await import('./lib/reader')
    const r = await readFile(file, onProgress)
    text = r.text
    if (!text) problem = [problem, 'لم يُعثر على نص مقروء في الملف. أدخِل البيانات يدوياً.'].filter(Boolean).join(' ')
    else if (r.pagesRead < r.pages) problem = `قُرئت أول ${r.pagesRead} صفحات من ${r.pages} فقط (ملف ممسوح ضوئياً).`
  } catch (e) { problem = [problem, e instanceof Error ? e.message : String(e)].filter(Boolean).join(' ') }
  // What the AI did not find is left empty; the on-device rules only fill in when the AI was not used.
  const found = fromAi ? Object.fromEntries(Object.entries(fromAi).filter(([k, v]) => k !== 'text' && v !== undefined)) as Partial<Doc> : extract(text)
  const match = found.blockNo && found.parcelNo ? db.parcels.find(p => p.blockNo === found.blockNo && p.parcelNo === found.parcelNo) : undefined
  const { heldOn, beforeHearing, replyBy, ...fields } = found as Partial<Doc> & { heldOn?: string; beforeHearing?: boolean; replyBy?: string }
  const doc = blankDoc(db, { ...fields, text, parcelId: match?.id, files: [{ id: fileId, name: file.name, type: file.type, size: file.size }], hearings: heldOn ? [{ date: heldOn, note: 'الجلسة المنعقدة المذكورة في الكتاب' }] : undefined })
  doc.replyDue = replyDeadline(doc, { replyBy, beforeHearing })
  return { doc, problem }
}
