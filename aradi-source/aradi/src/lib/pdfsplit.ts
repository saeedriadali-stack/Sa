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

export type PageRole = 'start' | 'continuation' | 'attachment'
/**
 * Letters from a page-by-page reading: a new letter opens at each page marked as a start, and everything up to the next start is its
 * continuation and attachments. A "start" that carries the same case number as the letter before it is that case's own statement
 * (a court's covering letter followed by the objection it forwards), so it stays with it.
 */
export function lettersFromPages(labels: { page: number; role: PageRole; caseNumber?: string }[], pages: number): { firstPage: number; lastPage: number; attachmentsFrom?: number }[] | null {
  const by = new Map(labels.map(l => [l.page, l]))
  for (let p = 1; p <= pages; p++) if (!by.has(p)) return null // a page nobody looked at: do not cut on a partial reading
  const norm = (s?: string) => (s ?? '').replace(/\s+/g, '').replace(/[\\-]/g, '/')
  const out: { firstPage: number; lastPage: number; attachmentsFrom?: number; caseNumber: string }[] = []
  for (let p = 1; p <= pages; p++) {
    const l = by.get(p)!; const cur = out[out.length - 1]; const no = norm(l.caseNumber)
    const opens = !cur || (l.role === 'start' && !(no && no === cur.caseNumber))
    if (opens) out.push({ firstPage: p, lastPage: p, caseNumber: no })
    else { cur.lastPage = p; if (l.role !== 'continuation') cur.attachmentsFrom ??= p; if (!cur.caseNumber) cur.caseNumber = l.role === 'continuation' ? no : '' }
  }
  return out.map(({ caseNumber: _n, ...l }) => l)
}

/** Page ranges typed by the user, e.g. "1-3, 4-6, 7". */
export function parseRanges(text: string, pages: number): LetterPlan[] | null {
  const parts = text.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).split(/[,،;؛\n]+/).map(s => s.trim()).filter(Boolean)
  const raw = parts.map(s => { const m = /^(\d+)\s*(?:[-–—:]|الى|إلى)?\s*(\d+)?$/.exec(s); return m ? { firstPage: Number(m[1]), lastPage: Number(m[2] ?? m[1]) } : null })
  return raw.length && raw.every(Boolean) ? planLetters(raw as { firstPage: number; lastPage: number }[], pages) : null
}
