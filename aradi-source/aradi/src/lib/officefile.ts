// Reading the rows of an Excel workbook and the paragraphs of a Word document, both of which are zipped XML.
import { strFromU8, unzipSync } from 'fflate'
import type { Line } from './seizure'

const ent = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&')
const texts = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => ent(m[1])).join('')

export function xlsxLines(bytes: Uint8Array): Line[] {
  const zip = unzipSync(bytes, { filter: f => /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(f.name) })
  const shared = zip['xl/sharedStrings.xml'] ? [...strFromU8(zip['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, ''), 't')) : []
  const out: Line[] = []
  const sheets = Object.keys(zip).filter(n => n.includes('worksheets/')).sort((a, b) => Number(/\d+/.exec(a.split('/').pop()!)![0]) - Number(/\d+/.exec(b.split('/').pop()!)![0]))
  sheets.forEach((name, si) => {
    for (const row of strFromU8(zip[name]).matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const cells = [...row[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(c => {
        const type = /\bt="(\w+)"/.exec(c[1])?.[1], body = c[2] ?? ''
        if (type === 'inlineStr') return texts(body, 't')
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]; if (v === undefined) return ''
        return type === 's' ? shared[Number(v)] ?? '' : ent(v)
      }).map(s => s.trim()).filter(Boolean)
      if (cells.length) out.push({ where: `${sheets.length > 1 ? `ورقة ${si + 1}، ` : ''}صف ${/\br="(\d+)"/.exec(row[1])?.[1] ?? '؟'}`, text: cells.join(' ') })
    }
  })
  return out
}

export function docxLines(bytes: Uint8Array): Line[] {
  const zip = unzipSync(bytes, { filter: f => f.name === 'word/document.xml' })
  const xml = zip['word/document.xml']; if (!xml) throw new Error('الملف ليس مستند Word صالحاً.')
  const out: Line[] = []; let n = 0
  // A table row is one line (a name is often split across its cells); other paragraphs are a line each.
  for (const block of strFromU8(xml).matchAll(/<w:tr\b[\s\S]*?<\/w:tr>|<w:p\b[\s\S]*?<\/w:p>/g)) {
    const row = block[0].startsWith('<w:tr')
    const text = (row ? [...block[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].map(c => texts(c[0].replace(/<\/w:p>/g, ' </w:p>'), 'w:t').trim()).filter(Boolean).join(' ') : texts(block[0].replace(/<w:tab\/>|<w:br\/>/g, '<w:t> </w:t>'), 'w:t')).replace(/\s+/g, ' ').trim()
    if (text) out.push({ where: row ? `صف جدول ${++n}` : `فقرة ${++n}`, text })
  }
  return out
}

export const textLines = (text: string): Line[] => text.split(/\r?\n/).map((t, i) => ({ where: `سطر ${i + 1}`, text: t.trim() })).filter(l => l.text)

/** The lines of a list of names, whatever kind of file it came in. */
export async function fileLines(file: File, onProgress: (m: string) => void = () => {}): Promise<Line[]> {
  const name = file.name.toLowerCase()
  if (/\.(xls|doc)$/.test(name)) throw new Error('صيغة قديمة لا تُقرأ هنا. افتح الملف واحفظه بصيغة ‎.xlsx‎ أو ‎.docx‎ ثم ارفعه.')
  if (/\.(xlsx|xlsm)$/.test(name)) return xlsxLines(new Uint8Array(await file.arrayBuffer()))
  if (/\.docx$/.test(name)) return docxLines(new Uint8Array(await file.arrayBuffer()))
  if (/\.(csv|txt)$/.test(name) || file.type.startsWith('text/')) return textLines(await file.text())
  const { readFile } = await import('./reader'); const r = await readFile(file, onProgress, false, 'table')
  if (!r.text.trim()) throw new Error('لم يُعثر على نص مقروء في الملف.')
  return textLines(r.text)
}

const colOf = (ref: string) => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
/** The first sheet of a workbook as rows of cells, each cell kept in its own column (empty cells are empty strings). */
export function xlsxRows(bytes: Uint8Array): string[][] {
  const zip = unzipSync(bytes, { filter: f => /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(f.name) })
  const shared = zip['xl/sharedStrings.xml'] ? [...strFromU8(zip['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, ''), 't')) : []
  const sheet = Object.keys(zip).filter(n => n.includes('worksheets/')).sort((a, b) => Number(/\d+/.exec(a.split('/').pop()!)![0]) - Number(/\d+/.exec(b.split('/').pop()!)![0]))[0]
  if (!sheet) throw new Error('الملف ليس مصنف Excel بصيغة ‎.xlsx‎.')
  const out: string[][] = []
  for (const row of strFromU8(zip[sheet]).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = []; let next = 0
    for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1]; const at = ref ? colOf(ref) : next; const type = /\bt="(\w+)"/.exec(c[1])?.[1], body = c[2] ?? ''
      const v = type === 'inlineStr' ? texts(body, 't') : (() => { const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]; return raw === undefined ? '' : type === 's' ? shared[Number(raw)] ?? '' : ent(raw) })()
      while (cells.length < at) cells.push(''); cells[at] = v.trim(); next = at + 1
    }
    if (cells.some(Boolean)) out.push(cells)
  }
  return out
}
/** A CSV or tab-separated text as rows of cells; quotes may hold the separator. */
export function csvRows(text: string): string[][] {
  const t = text.replace(/^\ufeff/, ''); const sep = (t.split('\n')[0].match(/\t/g)?.length ?? 0) > 0 ? '\t' : (t.split('\n')[0].match(/;/g)?.length ?? 0) > (t.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const out: string[][] = []; let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (quoted) { if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++ } else if (ch === '"') quoted = false; else cell += ch }
    else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell.trim()); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cell.trim()); cell = ''; if (row.some(Boolean)) out.push(row); row = [] }
    else cell += ch
  }
  row.push(cell.trim()); if (row.some(Boolean)) out.push(row)
  return out
}
export async function tableRows(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase()
  if (/\.xls$/.test(name)) throw new Error('صيغة ‎.xls‎ القديمة لا تُقرأ هنا. افتح الملف في Excel واحفظه بصيغة ‎.xlsx‎ ثم ارفعه.')
  if (/\.(xlsx|xlsm)$/.test(name)) return xlsxRows(new Uint8Array(await file.arrayBuffer()))
  if (/\.(csv|txt|tsv)$/.test(name) || file.type.startsWith('text/')) return csvRows(await file.text())
  throw new Error('ارفع قائمة الأسماء بصيغة Excel ‎(.xlsx)‎ أو CSV.')
}
