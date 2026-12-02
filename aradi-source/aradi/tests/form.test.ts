import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { fillForm, formItems, parseTables, readForm, replaceInParagraph, setMonthText } from '../src/lib/form'

const run = (t: string) => `<w:r><w:rPr><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const p = (...runs: string[]) => `<w:p w14:paraId="AAAA1111"><w:pPr><w:bidi/><w:rPr><w:sz w:val="24"/></w:rPr></w:pPr>${runs.map(run).join('')}</w:p>`
const tc = (inner: string) => `<w:tc><w:tcPr><w:tcW w:w="1000" w:type="dxa"/></w:tcPr>${inner}</w:tc>`
const tr = (...cells: string[]) => `<w:tr w:rsidR="00B9"><w:trPr><w:trHeight w:val="300"/></w:trPr>${cells.join('')}</w:tr>`
const tbl = (...rows: string[]) => `<w:tbl><w:tblPr><w:tblW w:w="5000"/></w:tblPr><w:tblGrid/>${rows.join('')}</w:tbl>`
const inner = (heads: string[], blanks: number) => tbl(tr(...heads.map(h => tc(p(h)))), ...Array.from({ length: blanks }, () => tr(...heads.map(() => tc('<w:p w14:paraId="BBBB2222"><w:pPr><w:rPr><w:b/></w:rPr></w:pPr></w:p>')))))
// The shape of the department's real form: a letter, then one table whose answers are mostly small tables of their own.
const FORM = `<w:document><w:body>${p('الموضوع: ', 'التقرير الشهري', ' لمكاتب محافظة قلقيلية', ' ', 'لشهر ', '10', '/2026')}${p('يبين ملخص الإنجاز لشهر ', '10', ' من العام', ' ', '202', '6', ':')}
${tbl(
  tr(tc(p('المساحة الممسوحة خلال الشهر')), tc(p('---') + p('تم انجاز كامل اعمال المساحة'))),
  tr(tc(p('مساحة', ' وارقام الاحواض المرسلة للتدقيق') + p('عدد الاحواض (', '   ', ')')), tc(inner(['البلد', 'الحوض', 'المساحة (دونم)'], 2) + '<w:p/>')),
  tr(tc(p('ارقام الاحواض المعادة وسبب رجوعها')), tc(inner(['البلد', 'الحوض', 'سبب الارجاع'], 2) + '<w:p/>')),
  tr(tc(p('عدد المعاملات المنجزة ومقدار الرسوم')), tc(inner(['عدد المعاملات', 'الرسوم(دينار)'], 1) + '<w:p/>')),
  tr(tc(p('عدد أوامر التصحيح الصادرة عن مكاتب المحافظة')), tc(p(' '))),
)}${p('التوصيات:')}</w:body></w:document>`
const docx = (xml: string) => zipSync({ '[Content_Types].xml': strToU8('<Types/>'), 'word/document.xml': strToU8(xml), 'word/media/image1.png': new Uint8Array([1, 2, 3]) })
const xmlOf = (f: Uint8Array) => strFromU8(unzipSync(f)['word/document.xml'])
const words = (xml: string) => xml.replace(/<\/w:p>/g, '¶').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
/** The answers side of the form after filling, each inner table as rows of cells. */
const answers = (xml: string) => parseTables(xml)[0].rows.map(r => r.cells[1].tables[0]?.rows.map(x => x.cells.map(c => words(xml.slice(c.start, c.end)).replace(/¶/g, '').trim())) ?? words(xml.slice(r.cells[1].start, r.cells[1].end)).replace(/¶/g, ' ').trim())

test('a table inside a cell belongs to that cell', () => {
  const t = parseTables(FORM); expect(t).toHaveLength(1); expect(t[0].rows).toHaveLength(5)
  expect(t[0].rows.map(r => r.cells[1].tables.length)).toEqual([0, 1, 1, 1, 0]); expect(t[0].rows[1].cells[1].tables[0].rows).toHaveLength(3)
})

test('the form\'s items are found with what each one takes', () => {
  expect(formItems(FORM)!.items).toEqual([
    { label: 'مساحة وارقام الاحواض المرسلة للتدقيق', kind: 'list', columns: ['البلد', 'الحوض', 'المساحة (دونم)'], counted: true, row: 1 },
    { label: 'ارقام الاحواض المعادة وسبب رجوعها', kind: 'list', columns: ['البلد', 'الحوض', 'سبب الارجاع'], counted: undefined, row: 2 },
    { label: 'عدد المعاملات المنجزة ومقدار الرسوم', kind: 'list', columns: ['عدد المعاملات', 'الرسوم(دينار)'], counted: undefined, row: 3 },
    { label: 'عدد أوامر التصحيح الصادرة عن مكاتب المحافظة', kind: 'value', row: 4 }]) // the row whose answer is printed in the form is not an item
  expect(readForm(docx(FORM))).toHaveLength(4); expect(readForm(docx('<w:document><w:body><w:p/></w:body></w:document>'))).toEqual([])
  expect(() => readForm(zipSync({ 'x.txt': strToU8('x') }))).toThrow('docx')
})

test('entries fill each item\'s own table, adding rows when there are more than the form\'s blanks', () => {
  const r = fillForm(docx(FORM), { month: '2026-11', values: { 'عدد اوامر التصحيح الصادره عن مكاتب المحافظه': '7', 'بند ليس في النموذج': '3' },
    lists: { 'مساحة وارقام الاحواض المرسلة للتدقيق': [['عزون', '24', '350'], ['حجة', '15', '120.5'], ['كفر ثلث', '7', '80']], 'ارقام الاحواض المعادة وسبب رجوعها': [['عزون', '10', 'نقص تواقيع & أختام']], 'عدد المعاملات المنجزة ومقدار الرسوم': [['42', '1260']] } })
  const xml = xmlOf(r.file)
  expect(answers(xml)).toEqual(['--- تم انجاز كامل اعمال المساحة',
    [['البلد', 'الحوض', 'المساحة (دونم)'], ['عزون', '24', '350'], ['حجة', '15', '120.5'], ['كفر ثلث', '7', '80']], // a third row was added
    [['البلد', 'الحوض', 'سبب الارجاع'], ['عزون', '10', 'نقص تواقيع &amp; أختام'], ['', '', '']], // the unused blank stays
    [['عدد المعاملات', 'الرسوم(دينار)'], ['42', '1260']], '7'])
  expect(r).toMatchObject({ lists: 3, rows: 5, values: 1, months: 2, unplaced: ['بند ليس في النموذج'] })
  expect(words(xml)).toContain('عدد الاحواض (3)'); expect(words(xml)).toContain('لشهر 11/2026'); expect(words(xml)).toContain('لشهر 11 من العام 2026:')
  expect(xml).toContain('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">عزون</w:t></w:r>') // written the way the blank row is formatted
  expect(xml.match(/w14:paraId="BBBB2222"/g)).toHaveLength(3) // only the one blank row left unused keeps the ids it came with; filled and added rows carry none, so no id is repeated
  expect(Object.keys(unzipSync(r.file))).toContain('word/media/image1.png')
})

test('with nothing to write the form comes back as it was, but for the month', () => {
  const r = fillForm(docx(FORM), { month: '2026-12', lists: { 'ارقام الاحواض المعادة وسبب رجوعها': [['', ' ', '']] }, values: {} })
  expect(r).toMatchObject({ lists: 0, rows: 0, values: 0, unplaced: [] }); expect(answers(xmlOf(r.file))[2]).toEqual([['البلد', 'الحوض', 'سبب الارجاع'], ['', '', ''], ['', '', '']])
  expect(words(xmlOf(r.file))).toContain('لشهر 12/2026'); expect(words(xmlOf(r.file))).toContain('عدد الاحواض ( )')
})

test('text that Word split over several runs is replaced as one', () => {
  const para = p('لشهر ', '10', ' من العام', ' ', '202', '6', ':')
  expect(words(replaceInParagraph(para, /\d{4}/, () => '2027'))).toBe('لشهر 10 من العام 2027:¶')
  expect(replaceInParagraph(para, /لا يوجد/, () => 'x')).toBe(para)
  expect(setMonthText(p('عن شهر تشرين'), '2026-11')).toMatchObject({ changed: 0 })
})
