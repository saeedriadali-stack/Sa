// The department's own blank monthly report (a Word .docx): its table gives the rows the offices are asked for, and the same
// file is filled with the month's figures when the report is exported, so the printed report is the form everyone knows.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

const ent = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const textOf = (xml: string) => ent([...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => m[1]).join('')).replace(/\s+/g, ' ').trim()
const fold = (s: string) => s.replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^ء-ي0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

interface Cell { start: number; end: number; text: string }
interface Table { rows: Cell[][] }
/** Every table of the document with the place of each cell in the XML. A table inside a table is read as part of its outer cell. */
export function tablesOf(xml: string): Table[] {
  const out: Table[] = []
  for (const t of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)) {
    const rows: Cell[][] = []
    for (const r of t[0].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) {
      const cells: Cell[] = []
      for (const c of r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)) { const start = t.index + r.index + c.index; cells.push({ start, end: start + c[0].length, text: textOf(c[0]) }) }
      if (cells.length) rows.push(cells)
    }
    if (rows.length) out.push({ rows })
  }
  return out
}

const TOTAL = /^(?:ال)?(?:مجموع|اجمالي|مجموع الكلي|مجموع العام)/
const officeIn = (cell: string, offices: string[]) => { const t = fold(cell); return t ? offices.findIndex(o => { const n = fold(o.replace(/^مكتب\s+/, '')); return n !== '' && (t === n || t.includes(n)) }) : -1 }
const lettered = (s: string) => /[ء-ي]{2}/.test(s) && !/^\d+$/.test(s)

export interface Layout {
  table: number
  /** 'columns': a row per item and a column per office. 'rows': a row per office and a column per item. 'single': items with one figure each. */
  shape: 'columns' | 'rows' | 'single'
  header: number; labelAt: number
  /** Where each office's figures go: column index when shape is 'columns', row index when 'rows'. */
  offices: Map<number, number>
  total?: number
  /** The items, with the row (or column) each sits in. */
  items: { label: string; at: number }[]
}

/** Finds the report's table in the form and how it is laid out. Undefined when no table looks like a form of figures. */
export function layoutOf(xml: string, offices: string[]): Layout | undefined {
  const tables = tablesOf(xml); let best: (Layout & { score: number }) | undefined
  tables.forEach((t, ti) => {
    // Offices across the top: the header is the row naming the most offices.
    let header = -1, named = 0
    t.rows.forEach((r, i) => { const n = new Set(r.map(c => officeIn(c.text, offices)).filter(x => x >= 0)).size; if (n > named) { named = n; header = i } })
    if (named >= 1 && t.rows.length - header > 1) {
      const cols = new Map<number, number>(); let total: number | undefined
      t.rows[header].forEach((c, ci) => { const o = officeIn(c.text, offices); if (o >= 0 && ![...cols.values()].includes(ci)) cols.set(o, ci); else if (TOTAL.test(fold(c.text))) total = ci })
      const body = t.rows.slice(header + 1), width = Math.max(...body.map(r => r.length))
      // The label column is the one, outside the offices' columns, that holds words in the most rows (a serial-number column holds none).
      let labelAt = 0, most = -1
      for (let ci = 0; ci < width; ci++) { if ([...cols.values()].includes(ci) || ci === total) continue; const n = body.filter(r => lettered(r[ci]?.text ?? '')).length; if (n > most) { most = n; labelAt = ci } }
      const items = body.map((r, k) => ({ label: r[labelAt]?.text ?? '', at: header + 1 + k })).filter(x => lettered(x.label) && !TOTAL.test(fold(x.label)))
      if (items.length && named >= 2) { const score = named * 10 + items.length; if (!best || score > best.score) best = { table: ti, shape: 'columns', header, labelAt, offices: cols, total, items, score } }
      if (items.length && named === 1 && !best) best = { table: ti, shape: 'columns', header, labelAt, offices: cols, total, items, score: 5 + items.length }
    }
    // Offices down the side: the first column names them and the header row names the items.
    const side = new Map<number, number>(); t.rows.forEach((r, ri) => { const o = officeIn(r[0]?.text ?? '', offices); if (o >= 0 && !side.has(o)) side.set(o, ri) })
    if (side.size >= 2) {
      const first = Math.min(...side.values()), head = first - 1
      if (head >= 0) {
        const items = t.rows[head].map((c, ci) => ({ label: c.text, at: ci })).filter(x => x.at > 0 && lettered(x.label) && !TOTAL.test(fold(x.label)))
        const totalRow = t.rows.findIndex(r => TOTAL.test(fold(r[0]?.text ?? '')))
        const score = side.size * 10 + items.length
        if (items.length && (!best || score > best.score)) best = { table: ti, shape: 'rows', header: head, labelAt: 0, offices: side, total: totalRow >= 0 ? totalRow : undefined, items, score }
      }
    }
  })
  if (best) { const { score: _s, ...layout } = best; return layout }
  // No office is named: a list of items with a blank beside each, as in the form one office fills.
  let single: Layout | undefined
  tables.forEach((t, ti) => {
    const width = Math.max(...t.rows.map(r => r.length)); if (width < 2) return
    let labelAt = 0, most = -1
    for (let ci = 0; ci < width; ci++) { const n = t.rows.filter(r => lettered(r[ci]?.text ?? '')).length; if (n > most) { most = n; labelAt = ci } }
    const blank = [...Array(width).keys()].find(ci => ci !== labelAt && t.rows.filter(r => !(r[ci]?.text ?? '').trim()).length >= t.rows.length / 2)
    if (blank === undefined) return
    const items = t.rows.map((r, ri) => ({ label: r[labelAt]?.text ?? '', at: ri })).filter(x => lettered(x.label) && !(t.rows[x.at][blank]?.text ?? '').trim() && !TOTAL.test(fold(x.label)))
    if (items.length >= 2 && (!single || items.length > single.items.length)) single = { table: ti, shape: 'single', header: -1, labelAt, offices: new Map(), total: blank, items }
  })
  return single
}

/** Where one figure goes in the form, as worked out by reading the form's text: an item, the office it is for ('' = the total), and the cell. */
export interface MapCell { label: string; office: string; table: number; row: number; col: number }
export interface TemplateMap { items: string[]; cells: MapCell[] }

/**
 * The form as plain text for a reader that cannot open Word files: its paragraphs, and every table cell with its position
 * (جدول/صف/خانة, counted from 1) and whether it is empty.
 */
export function outlineOf(bytes: Uint8Array): string {
  const xml = documentOf(bytes).xml; const tables = tablesOf(xml); const out: string[] = []; let ti = 0
  for (const block of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g)) {
    if (block[0].startsWith('<w:tbl>')) { const t = tables[ti++]; if (!t) continue; out.push(`[جدول ${ti}]`); t.rows.forEach((r, ri) => out.push(`  صف ${ri + 1}: ` + r.map((c, ci) => `(خانة ${ci + 1}) ${c.text || '<فارغة>'}`).join(' | '))) }
    else { const text = textOf(block[0]); if (text) out.push(text) }
  }
  return out.join('\n')
}
/** Keeps of a proposed map only what the form can take: cells that exist and are empty, for offices that are in the list. */
export function checkMap(bytes: Uint8Array, raw: { items: string[]; cells: { label: string; office: string; table: number; row: number; col: number }[] }, offices: string[]): TemplateMap {
  const tables = tablesOf(documentOf(bytes).xml); const seen = new Set<string>(); const cells: MapCell[] = []
  for (const c of raw.cells) {
    const cell = tables[c.table - 1]?.rows[c.row - 1]?.[c.col - 1]; const office = c.office.trim(); const key = `${c.table}/${c.row}/${c.col}`
    if (!cell || cell.text || seen.has(key) || !c.label.trim() || (office && !offices.includes(office))) continue
    seen.add(key); cells.push({ label: c.label.trim(), office, table: c.table, row: c.row, col: c.col })
  }
  return { items: [...new Set(raw.items.map(i => i.trim()).filter(Boolean))], cells }
}

const documentOf = (bytes: Uint8Array) => { const zip = unzipSync(bytes); const doc = zip['word/document.xml']; if (!doc) throw new Error('الملف ليس مستند Word بصيغة ‎.docx‎. افتحه في Word واحفظه بصيغة «مستند Word (‎.docx‎)» ثم ارفعه.'); return { zip, xml: strFromU8(doc) } }

/** The items the form asks for, in its order. */
export function templateItems(bytes: Uint8Array, offices: string[]): { labels: string[]; shape?: Layout['shape']; offices: number } {
  const layout = layoutOf(documentOf(bytes).xml, offices)
  return { labels: layout ? [...new Set(layout.items.map(i => i.label))] : [], shape: layout?.shape, offices: layout?.offices.size ?? 0 }
}

/** Writes a value into an empty cell, in the cell's own paragraph and with the formatting that paragraph sets for its text. */
function putInCell(cell: string, value: string): string {
  if (textOf(cell)) return cell // never over what the form itself prints there
  const p = /<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/.exec(cell); const run = (rPr: string) => `<w:r>${rPr}<w:t xml:space="preserve">${esc(value)}</w:t></w:r>`
  if (!p) return cell.replace('</w:tc>', `<w:p>${run('')}</w:p></w:tc>`)
  if (p[0] === '<w:p/>') return cell.replace('<w:p/>', `<w:p>${run('')}</w:p>`)
  const rPr = /<w:pPr>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)[\s\S]*?<\/w:pPr>/.exec(p[0])?.[1] ?? ''
  return cell.slice(0, p.index) + p[0].replace(/<\/w:p>$/, run(rPr) + '</w:p>') + cell.slice(p.index + p[0].length)
}

export interface Figures { offices: string[]; rows: { label: string; cells: (number | undefined)[]; total: number }[]; fields?: Record<string, string> }
/**
 * The form filled with the month's figures. Each figure goes to the cell where its item's row meets its office's column; cells the
 * form already prints something in are left alone. `{الشهر}`-style fields written in the form are replaced too.
 * Reports what could not be placed, so the user knows what to type in by hand.
 */
export function fillTemplate(bytes: Uint8Array, data: Figures, map?: TemplateMap): { file: Uint8Array; placed: number; missingItems: string[]; missingOffices: string[]; shape?: Layout['shape'] | 'mapped' } {
  const { zip, xml } = documentOf(bytes); const layout = map?.cells.length ? undefined : layoutOf(xml, data.offices)
  const edits: { start: number; end: number; value: string }[] = []; const missingItems: string[] = []; let missingOffices: string[] = []
  if (layout) {
    const t = tablesOf(xml)[layout.table]; const put = (c: Cell | undefined, v: number | undefined) => { if (c && v !== undefined) edits.push({ start: c.start, end: c.end, value: String(v) }) }
    missingOffices = layout.shape === 'single' ? [] : data.offices.filter((_, i) => !layout.offices.has(i))
    for (const row of data.rows) {
      const item = layout.items.find(i => fold(i.label) === fold(row.label)) ?? layout.items.find(i => fold(i.label).includes(fold(row.label)) || fold(row.label).includes(fold(i.label)))
      if (!item) { if (row.cells.some(c => c !== undefined)) missingItems.push(row.label); continue }
      if (layout.shape === 'columns') { layout.offices.forEach((ci, oi) => put(t.rows[item.at][ci], row.cells[oi])); if (layout.total !== undefined) put(t.rows[item.at][layout.total], row.total) }
      else if (layout.shape === 'rows') { layout.offices.forEach((ri, oi) => put(t.rows[ri][item.at], row.cells[oi])); if (layout.total !== undefined) put(t.rows[layout.total][item.at], row.total) }
      else put(t.rows[item.at][layout.total!], row.total)
    }
  }
  if (map?.cells.length) {
    // The cells were worked out from the form's own text: each figure goes to the cell named for its item and office.
    const tables = tablesOf(xml); const has = (label: string) => map.cells.some(c => fold(c.label) === fold(label))
    for (const row of data.rows) {
      if (!has(row.label)) { if (row.cells.some(c => c !== undefined)) missingItems.push(row.label); continue }
      for (const c of map.cells.filter(c => fold(c.label) === fold(row.label))) {
        const cell = tables[c.table - 1]?.rows[c.row - 1]?.[c.col - 1]; const oi = c.office ? data.offices.indexOf(c.office) : -1
        const v = c.office ? (oi >= 0 ? row.cells[oi] : undefined) : row.total
        if (cell && v !== undefined) edits.push({ start: cell.start, end: cell.end, value: String(v) })
      }
    }
    const perOffice = map.cells.some(c => c.office); missingOffices = perOffice ? data.offices.filter(o => !map.cells.some(c => c.office === o)) : []
  }
  let out = xml, placed = 0
  for (const e of edits.sort((a, b) => b.start - a.start)) { const before = out.slice(e.start, e.end), after = putInCell(before, e.value); if (after !== before) { out = out.slice(0, e.start) + after + out.slice(e.end); placed++ } }
  for (const [k, v] of Object.entries(data.fields ?? {})) out = out.split(`{${k}}`).join(esc(v))
  return { file: zipSync({ ...zip, 'word/document.xml': strToU8(out) }), placed, missingItems, missingOffices, shape: map?.cells.length ? 'mapped' : layout?.shape }
}

export interface Fill { table: number; row: number; col: number; text: string }
/**
 * Keeps of a reader's proposed fills only what can be trusted in an official report: a figure must be one of the month's own
 * figures (an office's entry or a total), never a number the reader produced; words are taken as they are.
 */
export function safeFills(fills: Fill[], known: number[]): { keep: Fill[]; dropped: Fill[] } {
  const ok = new Set(known.map(String)), keep: Fill[] = [], dropped: Fill[] = []
  for (const f of fills) { const t = f.text.trim().replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)); if (!t) continue; (/^[\d.,٬]+$/.test(t) && !ok.has(t.replace(/[,٬]/g, '')) ? dropped : keep).push({ ...f, text: t }) }
  return { keep, dropped }
}
/**
 * Writes words and figures into the form's empty cells, and replaces blanks left in its running text (a row of dots after
 * "عن شهر"), each only where the text to replace sits whole in one piece of the document and nowhere else.
 */
export function applyFills(bytes: Uint8Array, fills: Fill[], blanks: { find: string; replace: string }[] = []): { file: Uint8Array; placed: number; skipped: number } {
  const { zip, xml } = documentOf(bytes); const tables = tablesOf(xml); let out = xml, placed = 0, skipped = 0
  const edits = fills.flatMap(f => { const c = tables[f.table - 1]?.rows[f.row - 1]?.[f.col - 1]; if (!c || c.text) { skipped++; return [] } return [{ start: c.start, end: c.end, value: f.text }] })
  const seen = new Set<number>()
  for (const e of edits.sort((a, b) => b.start - a.start)) { if (seen.has(e.start)) { skipped++; continue } seen.add(e.start); const before = out.slice(e.start, e.end), after = putInCell(before, e.value); if (after !== before) { out = out.slice(0, e.start) + after + out.slice(e.end); placed++ } else skipped++ }
  // Longest first: a short run of dots is only unambiguous once the longer runs containing it have been filled.
  for (const b of blanks.slice().sort((x, y) => y.find.length - x.find.length)) {
    const find = esc(b.find); if (!b.find.trim() || !b.replace.trim()) continue
    const hits = [...out.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].filter(m => m[1].includes(find))
    if (hits.length !== 1 || hits[0][1].split(find).length !== 2) { skipped++; continue }
    const at = hits[0].index + hits[0][0].indexOf(find, hits[0][0].indexOf('>') + 1); out = out.slice(0, at) + esc(b.replace) + out.slice(at + find.length); placed++
  }
  return { file: zipSync({ ...zip, 'word/document.xml': strToU8(out) }), placed, skipped }
}
