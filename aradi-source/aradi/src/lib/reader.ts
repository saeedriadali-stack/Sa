// Everything here runs on the device: the PDF engine, the OCR engine and the Arabic model are bundled into the app.
import workerSrc from 'tesseract.js/dist/worker.min.js?raw'
import coreSrc from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?raw'
import araUrl from '@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz?inline'
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker&inline'

export interface ReadResult { text: string; method: 'pdf-text' | 'ocr'; pages: number; pagesRead: number }
export type Progress = (message: string, fraction?: number) => void

/** Scanned pages beyond this are not read; the first pages carry the heading, number and dates. */
const MAX_OCR_PAGES = 3
/** Engine and worker in one script: a page opened from disk cannot let a worker import a second blob. */
const workerUrl = () => URL.createObjectURL(new Blob([
  // The library insists on downloading the language model; hand it the bundled copy instead of the network.
  `self.fetch = (f => (u, o) => f(String(u).includes('ara.traineddata') ? ${JSON.stringify(araUrl)} : u, o))(self.fetch);\n`,
  coreSrc, '\n', workerSrc,
], { type: 'text/javascript' }))

let ocr: Promise<import('tesseract.js').Worker> | null = null
let report: Progress = () => {}
function ocrWorker() {
  ocr ??= (async () => {
    const { createWorker } = await import('tesseract.js')
    return createWorker('ara', 1, {
      workerPath: workerUrl(), workerBlobURL: false, cacheMethod: 'none', gzip: true, langPath: 'https://bundled.invalid',
      errorHandler: () => {},
      logger: m => { if (m.status === 'recognizing text') report('قراءة النص من الصورة…', m.progress) },
    })
  })()
  ocr.catch(() => { ocr = null })
  return ocr
}
/** How the page is laid out: 'auto' for letters, 'table' for forms and ruled tables, which the automatic mode skips. */
export type Layout = 'auto' | 'table'
async function recognize(image: Blob | HTMLCanvasElement, layout: Layout = 'auto'): Promise<string> {
  const w = await ocrWorker()
  // 3 = fully automatic, which skips ruled tables altogether; 11 = sparse text, which finds every cell (a label, then its number on the next line).
  await w.setParameters({ tessedit_pageseg_mode: (layout === 'table' ? '11' : '3') as never })
  return (await w.recognize(image)).data.text
}

/** Arabic letters carry the content; a PDF "text layer" of a few stray marks means the page is really a scan. */
const meaningful = (text: string) => (text.match(/[ء-ي]/g)?.length ?? 0) >= 20

/**
 * Some PDFs store Arabic as positioned glyphs in left-to-right visual order, using presentation forms.
 * Those lines are put back in reading order and plain letters; ordinary lines are joined as they are.
 */
export function joinLine(items: string[]): string {
  const visual = items.some(s => /[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s))
  if (!visual) return items.join('').normalize('NFKC')
  // Brackets come out mirrored along with the reversed order.
  return [...items].reverse().join('').normalize('NFKC').replace(/[()]/g, c => (c === '(' ? ')' : '('))
}

async function readPdf(file: Blob, onProgress: Progress, forceOcr: boolean, layout: Layout): Promise<ReadResult> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerPort ??= new PdfWorker()
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true })
  const pdf = await task.promise
  try {
    const parts: string[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress(`قراءة الصفحة ${i} من ${pdf.numPages}…`, i / pdf.numPages)
      const content = await (await pdf.getPage(i)).getTextContent()
      let line: string[] = []
      for (const item of content.items) if ('str' in item) { line.push(item.str); if (item.hasEOL) { parts.push(joinLine(line)); line = [] } }
      parts.push(joinLine(line))
    }
    const text = parts.map(l => l.replace(/ +/g, ' ').trim()).filter(Boolean).join('\n')
    if (!forceOcr && meaningful(text)) return { text, method: 'pdf-text', pages: pdf.numPages, pagesRead: pdf.numPages }

    const count = Math.min(pdf.numPages, MAX_OCR_PAGES); const out: string[] = []
    for (let i = 1; i <= count; i++) {
      const page = await pdf.getPage(i)
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas'); canvas.width = viewport.width; canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
      report = (m, f) => onProgress(`${m} (صفحة ${i} من ${count})`, f)
      out.push(await recognize(canvas, layout))
    }
    return { text: out.join('\n').trim(), method: 'ocr', pages: pdf.numPages, pagesRead: count }
  } finally { void task.destroy() }
}

/** Text of a PDF or image. Throws an Arabic message for anything else or for a file that cannot be opened. */
export async function readFile(file: File, onProgress: Progress = () => {}, forceOcr = false, layout: Layout = 'auto'): Promise<ReadResult> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf && !file.type.startsWith('image/')) throw new Error('نوع الملف غير مدعوم للقراءة. المدعوم: PDF والصور.')
  try {
    if (isPdf) return await readPdf(file, onProgress, forceOcr, layout)
    report = onProgress; onProgress('تجهيز قارئ الصور…')
    return { text: (await recognize(file, layout)).trim(), method: 'ocr', pages: 1, pagesRead: 1 }
  } catch (e) {
    throw new Error('تعذّرت قراءة الملف: ' + (e instanceof Error ? e.message : String(e)))
  }
}
