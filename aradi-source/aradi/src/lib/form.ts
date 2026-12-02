// The department's monthly report as it is really written: a letter with one table of items, where most items hold a small
// table of their own (البلد، الحوض، المساحة) to list what the offices did, and a few take a single figure.
// This file finds those items in the Word form and writes the month's entries into it, adding rows when a list is longer
// than the blanks the form came with.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

const ent = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const T = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g
/** The words of a piece of the document, a space between its paragraphs. */
const textOf = (xml: string) => ent(xml.split('</w:p>').map(par => [...par.matchAll(T)].map(m => m[1]).join('')).join(' ')).replace(/\s+/g, ' ').trim()
export const foldLabel = (s: string) => s.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0621-\u064A0-9A-Za-z ]+/g, ' ').replace(/\s+/g, ' ').trim()

export interface TCell { start: number; end: number; tables: TTable[] }
export interface TRow { start: number; end: number; cells: TCell[] }
export interface TTable { start: number; end: number; rows: TRow[] }
/** The tables of the document as a tree: a table inside a cell belongs to that cell, not to the list of top tables. */
export function parseTables(xml: string): TTable[] {
  const top: TTable[] = []; const stack: (TTable | TRow | TCell)[] = []
  for (const m of xml.matchAll(/<w:(tbl|tr|tc)(?:\s[^>]*)?>|<\/w:(tbl|tr|tc)>/g)) {
    if (m[0].endsWith('/>')) continue
    const open = m[1], close = m[2], parent = stack[stack.length - 1]
    if (open === 'tbl') { const t: TTable = { start: m.index, end: -1, rows: [] }; if (parent && 'tables' in parent) parent.tables.push(t); else if (!parent) top.push(t); stack.push(t) }
    else if (open === 'tr') { const r: TRow = { start: m.index, end: -1, cells: [] }; if (parent && 'rows' in parent) parent.rows.push(r); stack.push(r) }
    else if (open === 'tc') { const c: TCell = { start: m.index, end: -1, tables: [] }; if (parent && 'cells' in parent) parent.cells.push(c); stack.push(c) }
    else if (close) { const node = stack.pop(); if (node) node.end = m.index + m[0].length }
  }
  return top
}
/** A cell's own words, without those of a table inside it. */
const ownText = (xml: string, c: TCell) => { let s = xml.slice(c.start, c.end); for (const t of c.tables.slice().reverse()) s = s.slice(0, t.start - c.start) + s.slice(t.end - c.start); return textOf(s) }

export type ItemKind = 'list' | 'value'
export interface FormItem {
  label: string; kind: ItemKind
  /** For a list: the headings of the item's own table, in the form's order. */
  columns?: string[]
  /** The label leaves a blank in brackets for how many entries the list has: «عدد الاحواض (   )». */
  counted?: boolean
  row: number
}
const COUNT = /عدد[^()]{0,30}\(\s*\)/
/**
 * The items the form asks for. The form's table is the two-column one with the most items: the item's name on one side and, on
 * the other, either a small table of headed blank rows (a list) or an empty cell (one figure). A row whose answer is already
 * printed in the form is not an item to fill.
 */
export function formItems(xml: string): { table: number; items: FormItem[] } | undefined {
  let best: { table: number; items: FormItem[] } | undefined
  parseTables(xml).forEach((t, ti) => {
    const items: FormItem[] = []
    t.rows.forEach((r, ri) => {
      if (r.cells.length !== 2) return
      const [a, b] = r.cells; const raw = ownText(xml, a); if (!/[\u0621-\u064A]{3}/.test(raw)) return
      const label = raw.replace(COUNT, '').replace(/[\s:/\\-]+$/, '').trim(); const inner = b.tables[0]
      if (inner && inner.rows.length >= 2) {
        const columns = inner.rows[0].cells.map(c => ownText(xml, c)); const blank = inner.rows.slice(1).every(row => row.cells.every(c => !ownText(xml, c)))
        if (columns.every(Boolean) && blank) items.push({ label, kind: 'list', columns, counted: COUNT.test(raw) || undefined, row: ri })
      } else if (!inner && !ownText(xml, b)) items.push({ label, kind: 'value', row: ri })
    })
    if (items.length >= 2 && (!best || items.length > best.items.length)) best = { table: ti, items }
  })
  return best
}

const documentOf = (bytes: Uint8Array) => { const zip = unzipSync(bytes); const doc = zip['word/document.xml']; if (!doc) throw new Error('الملف ليس مستند Word بصيغة ‎.docx‎. افتحه في Word واحفظه بصيغة «مستند Word (‎.docx‎)» ثم ارفعه.'); return { zip, xml: strFromU8(doc) } }
export const readForm = (bytes: Uint8Array) => formItems(documentOf(bytes).xml)?.items ?? []

/** Writes into an empty cell, in its own paragraph and with the look that paragraph gives its text. */
function putInCell(cell: string, value: string): string {
  if (!value.trim() || textOf(cell)) return cell
  const p = /<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/.exec(cell)
  const run = (rPr: string) => `<w:r>${rPr}<w:t xml:space="preserve">${esc(value)}</w:t></w:r>`
  if (!p) return cell.replace(/<\/w:tc>$/, `<w:p>${run('')}</w:p></w:tc>`)
  if (p[0] === '<w:p/>') return cell.replace('<w:p/>', `<w:p>${run('')}</w:p>`)
  const rPr = /<w:pPr>[\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)[\s\S]*?<\/w:pPr>/.exec(p[0])?.[1] ?? /<w:r[ >][\s\S]*?(<w:rPr>[\s\S]*?<\/w:rPr>)/.exec(p[0])?.[1] ?? ''
  return cell.slice(0, p.index) + p[0].replace(/<\/w:p>$/, run(rPr) + '</w:p>') + cell.slice(p.index + p[0].length)
}

/**
 * Replaces, inside one paragraph, the first stretch of its text that matches, even when Word has split that text over several
 * runs: the new words go where the stretch began and the rest of the stretch is removed, so every run keeps its own look.
 */
export function replaceInParagraph(para: string, find: RegExp, make: (m: RegExpExecArray) => string): string {
  const nodes = [...para.matchAll(T)].map(m => ({ at: m.index, raw: m[0], text: ent(m[1]) })); const full = nodes.map(n => n.text).join(''); const hit = find.exec(full); if (!hit) return para
  const from = hit.index, to = hit.index + hit[0].length, fresh = make(hit); let pos = 0, out = para
  const edits: { at: number; raw: string; text: string }[] = []
  for (const n of nodes) {
    const a = pos, b = pos + n.text.length; pos = b
    if (b <= from && !(a === b && a === from) || a >= to) continue
    const text = (a <= from ? n.text.slice(0, from - a) + fresh : '') + (b > to ? n.text.slice(to - a) : '')
    edits.push({ at: n.at, raw: n.raw, text })
  }
  for (const e of edits.reverse()) out = out.slice(0, e.at) + `<w:t xml:space="preserve">${esc(e.text)}</w:t>` + out.slice(e.at + e.raw.length)
  return out
}
/** The month named in the letter's own sentences («لشهر 10/2026»، «لشهر 10 من العام 2026») brought to the month being reported. */
export function setMonthText(xml: string, month: string): { xml: string; changed: number } {
  const y = month.slice(0, 4), m = String(Number(month.slice(5, 7))); let changed = 0
  const out = xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, p => {
    if (p.includes('<w:tbl')) return p
    let q = replaceInParagraph(p, /(لشهر\s*)\d{1,2}(\s*[\/\\-]\s*)\d{4}/, h => `${h[1]}${m}${h[2]}${y}`)
    q = replaceInParagraph(q, /(لشهر\s*)\d{1,2}(\s*من\s*(?:ال)?(?:عام|سنة|سنه)\s*)\d{4}/, h => `${h[1]}${m}${h[2]}${y}`)
    if (q !== p) changed++
    return q
  })
  return { xml: out, changed }
}

export interface FormData { month: string; lists: Record<string, string[][]>; values: Record<string, string> }
/**
 * The form filled for the month. Each list goes into its item's own table, one entry a row, adding rows like the form's blank
 * ones when there are more entries than blanks; each single figure goes into its empty cell; the count left in brackets beside a
 * list's name is filled; and the month in the letter's sentences is set. Items are matched by name, whatever their order.
 */
export function fillForm(bytes: Uint8Array, data: FormData): { file: Uint8Array; lists: number; rows: number; values: number; months: number; unplaced: string[] } {
  const { zip, xml } = documentOf(bytes); const form = formItems(xml); const done = { lists: 0, rows: 0, values: 0 }; let out = xml
  const pick = <V,>(rec: Record<string, V>, label: string) => { const k = Object.keys(rec).find(x => foldLabel(x) === foldLabel(label)); return k === undefined ? undefined : rec[k] }
  const used = new Set<string>()
  if (form) {
    const table = parseTables(xml)[form.table]
    // From the last item up, so the places of the earlier ones in the text are still right.
    for (const item of form.items.slice().reverse()) {
      const row = table.rows[item.row], [labelCell, answer] = row.cells
      if (item.kind === 'list') {
        const entries = (pick(data.lists, item.label) ?? []).filter(e => e.some(v => v?.trim())); if (!entries.length) continue
        used.add(foldLabel(item.label))
        const inner = answer.tables[0], blanks = inner.rows.slice(1), model = out.slice(blanks[0].start, blanks[0].end).replace(/ w14:(?:paraId|textId)="[^"]*"/g, '')
        const made = entries.map(e => { let k = 0; return model.replace(/<w:tc>[\s\S]*?<\/w:tc>/g, c => putInCell(c, e[k++] ?? '')) }).join('')
        const spare = blanks.length > entries.length ? out.slice(blanks[entries.length].start, blanks[blanks.length - 1].end) : ''
        out = out.slice(0, blanks[0].start) + made + spare + out.slice(blanks[blanks.length - 1].end)
        done.lists++; done.rows += entries.length
        if (item.counted) { const cell = out.slice(labelCell.start, labelCell.end); const next = cell.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, p => replaceInParagraph(p, /\(\s*\)/, () => `(${entries.length})`)); out = out.slice(0, labelCell.start) + next + out.slice(labelCell.end) }
      } else {
        const v = pick(data.values, item.label); if (v === undefined || !String(v).trim()) continue
        used.add(foldLabel(item.label))
        const cell = out.slice(answer.start, answer.end), next = putInCell(cell, String(v)); if (next !== cell) { out = out.slice(0, answer.start) + next + out.slice(answer.end); done.values++ }
      }
    }
  }
  const unplaced = [...Object.entries(data.lists).filter(([, v]) => v.some(e => e.some(x => x?.trim()))), ...Object.entries(data.values).filter(([, v]) => String(v).trim())].map(([k]) => k).filter(k => !used.has(foldLabel(k)))
  const dated = setMonthText(out, data.month)
  return { file: zipSync({ ...zip, 'word/document.xml': strToU8(dated.xml) }), ...done, months: dated.changed, unplaced }
}
