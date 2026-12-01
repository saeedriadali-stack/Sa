import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { fillTemplate, layoutOf, tablesOf, templateItems } from '../src/lib/template'

const OFFICES = ['مكتب عزون', 'مكتب كفر ثلث', 'مكتب حجة', 'مكتب جينصافوط']
const tc = (t: string, pPr = '') => `<w:tc><w:tcPr><w:tcW w:w="1000"/></w:tcPr><w:p>${pPr}${t ? `<w:r><w:t>${t}</w:t></w:r>` : ''}</w:p></w:tc>`
const tr = (...cells: string[]) => `<w:tr>${cells.join('')}</w:tr>`
const docx = (body: string) => zipSync({ '[Content_Types].xml': strToU8('<Types/>'), 'word/styles.xml': strToU8('<w:styles/>'), 'word/document.xml': strToU8(`<w:document><w:body>${body}</w:body></w:document>`) })
const xmlOf = (file: Uint8Array) => strFromU8(unzipSync(file)['word/document.xml'])
const grid = (file: Uint8Array) => tablesOf(xmlOf(file)).map(t => t.rows.map(r => r.map(c => c.text)))

const BOLD = '<w:pPr><w:jc w:val="center"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:pPr>'
const acrossTop = docx(`<w:p><w:r><w:t>التقرير الشهري لشهر {الشهر}</w:t></w:r></w:p><w:tbl><w:tblPr/>
  ${tr(tc('م'), tc('البيان'), tc('عزون'), tc('كفر ثلث'), tc('حجة'), tc('جينصافوط'), tc('المجموع'))}
  ${tr(tc('1'), tc('عدد القطع التي تم مسحها'), tc('', BOLD), tc(''), tc(''), tc(''), tc(''))}
  ${tr(tc('2'), tc('عدد الادعاءات المقدَّمة'), tc(''), tc(''), tc(''), tc(''), tc(''))}
  ${tr(tc('3'), tc('عدد الأحواض المعلّقة'), tc(''), tc('—'), tc(''), tc(''), tc(''))}
  ${tr(tc(''), tc('المجموع'), tc(''), tc(''), tc(''), tc(''), tc(''))}</w:tbl>`)

test('the form\'s own rows are read, skipping the serial column and the totals row', () => {
  expect(templateItems(acrossTop, OFFICES)).toEqual({ labels: ['عدد القطع التي تم مسحها', 'عدد الادعاءات المقدَّمة', 'عدد الأحواض المعلّقة'], shape: 'columns', offices: 4 })
  expect(layoutOf(xmlOf(acrossTop), OFFICES)).toMatchObject({ shape: 'columns', header: 0, labelAt: 1, total: 6 })
})

test('figures land where the item\'s row meets the office\'s column, in the form\'s own formatting', () => {
  const r = fillTemplate(acrossTop, { offices: OFFICES, fields: { 'الشهر': 'تشرين الثاني 2026' }, rows: [
    { label: 'عدد القطع التي تم مسحها', cells: [12, 0, undefined, 7], total: 19 }, { label: 'عدد الادعاءات المقدمة', cells: [5, 3, 2, 1], total: 11 },
    { label: 'عدد الأحواض المعلّقة', cells: [1, 9, 1, 1], total: 12 }, { label: 'بند ليس في النموذج', cells: [4, undefined, undefined, undefined], total: 4 }, { label: 'بند فارغ', cells: [undefined, undefined, undefined, undefined], total: 0 }] })
  expect(grid(r.file)[0]).toEqual([['م', 'البيان', 'عزون', 'كفر ثلث', 'حجة', 'جينصافوط', 'المجموع'],
    ['1', 'عدد القطع التي تم مسحها', '12', '0', '', '7', '19'], ['2', 'عدد الادعاءات المقدَّمة', '5', '3', '2', '1', '11'],
    ['3', 'عدد الأحواض المعلّقة', '1', '—', '1', '1', '12'], ['', 'المجموع', '', '', '', '', '']]) // the dash the form prints is not written over
  expect(r).toMatchObject({ placed: 13, missingItems: ['بند ليس في النموذج'], missingOffices: [], shape: 'columns' })
  const xml = xmlOf(r.file)
  expect(xml).toContain('<w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">12</w:t></w:r>') // bold like the cell it went into
  expect(xml).toContain('التقرير الشهري لشهر تشرين الثاني 2026'); expect(Object.keys(unzipSync(r.file)).sort()).toEqual(['[Content_Types].xml', 'word/document.xml', 'word/styles.xml'])
})

test('a form with the offices down the side is filled the other way round', () => {
  const side = docx(`<w:tbl>${tr(tc('المكتب'), tc('القطع المنجزة'), tc('الاعتراضات'))}${tr(tc('مكتب تسوية عزون'), tc(''), tc(''))}${tr(tc('مكتب تسوية حجة'), tc(''), tc(''))}${tr(tc('المجموع'), tc(''), tc(''))}</w:tbl>`)
  expect(templateItems(side, OFFICES)).toMatchObject({ labels: ['القطع المنجزة', 'الاعتراضات'], shape: 'rows', offices: 2 })
  const r = fillTemplate(side, { offices: OFFICES, rows: [{ label: 'القطع المنجزة', cells: [12, 4, 7, 1], total: 24 }, { label: 'الاعتراضات', cells: [2, undefined, 3, undefined], total: 5 }] })
  expect(grid(r.file)[0]).toEqual([['المكتب', 'القطع المنجزة', 'الاعتراضات'], ['مكتب تسوية عزون', '12', '2'], ['مكتب تسوية حجة', '7', '3'], ['المجموع', '24', '5']])
  expect(r.missingOffices).toEqual(['مكتب كفر ثلث', 'مكتب جينصافوط'])
})

test('a one-office form of items and blanks gives its items and takes the totals', () => {
  const one = docx(`<w:tbl>${tr(tc('اسم المكتب'), tc('تسوية'))}</w:tbl><w:tbl>${tr(tc('عدد القطع التي تم مسحها'), tc(''))}${tr(tc('عدد المراجعين'), tc(''))}${tr(tc('ملاحظات'), tc(''))}</w:tbl>`)
  expect(templateItems(one, OFFICES)).toMatchObject({ labels: ['عدد القطع التي تم مسحها', 'عدد المراجعين', 'ملاحظات'], shape: 'single' })
  expect(grid(fillTemplate(one, { offices: OFFICES, rows: [{ label: 'عدد المراجعين', cells: [1, 2, 3, 4], total: 10 }] }).file)[1]).toEqual([['عدد القطع التي تم مسحها', ''], ['عدد المراجعين', '10'], ['ملاحظات', '']])
})

test('a file that is not a Word document, or has no table of figures, is said so', () => {
  expect(() => templateItems(zipSync({ 'x.txt': strToU8('x') }), OFFICES)).toThrow('docx')
  expect(templateItems(docx('<w:p><w:r><w:t>نص بلا جدول</w:t></w:r></w:p>'), OFFICES)).toEqual({ labels: [], shape: undefined, offices: 0 })
  expect(fillTemplate(docx('<w:p/>'), { offices: OFFICES, rows: [{ label: 'x', cells: [1], total: 1 }] }).placed).toBe(0)
})
