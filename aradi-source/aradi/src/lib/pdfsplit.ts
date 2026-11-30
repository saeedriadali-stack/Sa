// Cutting one scanned PDF that holds several letters into one PDF per letter.
export interface LetterPlan { firstPage: number; lastPage: number; attachmentsFrom?: number; title?: string }

/**
 * Turns a proposed split into one that is safe to act on: pages 1..n each land in exactly one letter, in order.
 * Pages nobody claimed stay with the letter before them (attachments are easier to lose than to move), and a proposal that
 * overlaps, runs backwards or is empty is refused, so the file is kept whole rather than cut wrongly.
 */
export function planLetters(raw: { firstPage: number; lastPage: number; attachmentsFrom?: number; title?: string }[], pages: number): LetterPlan[] | null {
  const list = raw.filter(l => Number.isInteger(l.firstPage) && Number.isInteger(l.lastPage)).slice().sort((a, b) => a.firstPage - b.firstPage)
  if (!list.length || pages < 1) return null
  let next = 1; const out: LetterPlan[] = []
  for (const l of list) {
    if (l.firstPage < next || l.lastPage < l.firstPage || l.lastPage > pages) return null
    if (l.firstPage > next) { if (!out.length) return null; out[out.length - 1].lastPage = l.firstPage - 1; out[out.length - 1].attachmentsFrom ??= next }
    const att = l.attachmentsFrom && l.attachmentsFrom > l.firstPage && l.attachmentsFrom <= l.lastPage ? l.attachmentsFrom : undefined
    out.push({ firstPage: l.firstPage, lastPage: l.lastPage, attachmentsFrom: att, title: l.title?.trim() || undefined }); next = l.lastPage + 1
  }
  if (next <= pages) { const last = out[out.length - 1]; last.attachmentsFrom ??= next; last.lastPage = pages }
  return out
}

export async function pageCount(file: Blob): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  return (await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })).getPageCount()
}

/** One new PDF per letter, holding its pages (attachments included) in their original order. */
export async function splitPdf(file: File, plan: LetterPlan[]): Promise<File[]> {
  const { PDFDocument } = await import('pdf-lib')
  const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true }); const stem = file.name.replace(/\.pdf$/i, '')
  const out: File[] = []
  for (const [i, l] of plan.entries()) {
    const doc = await PDFDocument.create()
    for (const p of await doc.copyPages(src, Array.from({ length: l.lastPage - l.firstPage + 1 }, (_, k) => l.firstPage - 1 + k))) doc.addPage(p)
    out.push(new File([await doc.save() as BlobPart], `${stem} — كتاب ${i + 1} (ص ${l.firstPage}${l.lastPage > l.firstPage ? `–${l.lastPage}` : ''}).pdf`, { type: 'application/pdf' }))
  }
  return out
}
