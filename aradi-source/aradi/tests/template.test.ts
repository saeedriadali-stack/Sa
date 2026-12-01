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

import { checkMap, outlineOf } from '../src/lib/template'
test('the form is laid out as text with each cell\'s place, for a reader that cannot open Word files', () => {
  expect(outlineOf(acrossTop).split('\n').slice(0, 3)).toEqual(['التقرير الشهري لشهر {الشهر}', '[جدول 1]', '  صف 1: (خانة 1) م | (خانة 2) البيان | (خانة 3) عزون | (خانة 4) كفر ثلث | (خانة 5) حجة | (خانة 6) جينصافوط | (خانة 7) المجموع'])
  expect(outlineOf(acrossTop)).toContain('  صف 2: (خانة 1) 1 | (خانة 2) عدد القطع التي تم مسحها | (خانة 3) <فارغة>')
})

test('a map worked out from the form\'s text is kept only where the form can take it, and fills those cells', () => {
  const cell = (label: string, office: string, row: number, col: number) => ({ label, office, table: 1, row, col })
  const map = checkMap(acrossTop, { items: [' عدد القطع التي تم مسحها ', 'عدد الأحواض المعلّقة', ''], cells: [cell('عدد القطع التي تم مسحها', 'مكتب عزون', 2, 3), cell('عدد القطع التي تم مسحها', '', 2, 7),
    cell('عدد القطع التي تم مسحها', 'مكتب نابلس', 2, 4), cell('عدد الأحواض المعلّقة', 'مكتب كفر ثلث', 4, 4), cell('عدد الأحواض المعلّقة', 'مكتب حجة', 9, 9), cell('عدد الأحواض المعلّقة', 'مكتب حجة', 2, 3)] }, OFFICES)
  expect(map.items).toEqual(['عدد القطع التي تم مسحها', 'عدد الأحواض المعلّقة'])
  expect(map.cells.map(c => [c.office, c.row, c.col])).toEqual([['مكتب عزون', 2, 3], ['', 2, 7]]) // unknown office, a printed cell, a cell outside the table and a cell used twice are dropped
  const r = fillTemplate(acrossTop, { offices: OFFICES, rows: [{ label: 'عدد القطع التي تم مسحها', cells: [12, 4, 7, 1], total: 24 }, { label: 'عدد الادعاءات المقدَّمة', cells: [5, undefined, undefined, undefined], total: 5 }] }, map)
  expect(grid(r.file)[0][1]).toEqual(['1', 'عدد القطع التي تم مسحها', '12', '', '', '', '24'])
  expect(r).toMatchObject({ placed: 2, shape: 'mapped', missingItems: ['عدد الادعاءات المقدَّمة'], missingOffices: ['مكتب كفر ثلث', 'مكتب حجة', 'مكتب جينصافوط'] })
})

import { applyFills, safeFills } from '../src/lib/template'
test('a reader\'s figures are accepted only when they are the month\'s own; its words are taken', () => {
  const f = (text: string, col = 1) => ({ table: 1, row: 1, col, text })
  const r = safeFills([f('12'), f('١٩'), f('13'), f('نقص في الكادر'), f(' '), f('1,200'), f('عدد 13 مراجعاً')], [12, 19, 1200])
  expect(r.keep.map(x => x.text)).toEqual(['12', '19', 'نقص في الكادر', '1,200', 'عدد 13 مراجعاً']); expect(r.dropped.map(x => x.text)).toEqual(['13'])
})

test('words and figures go into the form\'s empty cells and its dotted blanks, and nowhere else', () => {
  const form = docx(`<w:p><w:r><w:t>التقرير الشهري عن شهر ............ لسنة ......</w:t></w:r></w:p><w:tbl>${tr(tc('المعيقات'), tc(''))}${tr(tc('التوصيات'), tc('مطبوع'))}</w:tbl>`)
  const r = applyFills(form, [{ table: 1, row: 1, col: 2, text: 'مكتب عزون: نقص في الكادر & الأجهزة.' }, { table: 1, row: 2, col: 2, text: 'لا يُكتب' }, { table: 3, row: 1, col: 1, text: 'x' }, { table: 1, row: 1, col: 2, text: 'مرة ثانية' }],
    [{ find: '............', replace: 'تشرين الثاني' }, { find: '......', replace: '2026' }, { find: 'غير موجود', replace: 'x' }])
  expect(grid(r.file)[0]).toEqual([['المعيقات', 'مكتب عزون: نقص في الكادر & الأجهزة.'], ['التوصيات', 'مطبوع']])
  expect(xmlOf(r.file)).toContain('عن شهر تشرين الثاني لسنة 2026') // the long run first, so the short one is then the only one left
  expect(r).toMatchObject({ placed: 3 })
  expect(xmlOf(applyFills(form, [], [{ find: '......', replace: '2026' }]).file)).toContain('عن شهر ............ لسنة ......') // on its own the short run fits two places: left alone
})
