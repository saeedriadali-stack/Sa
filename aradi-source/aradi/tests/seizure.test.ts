import { strToU8, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { docxLines, textLines, xlsxLines } from '../src/lib/officefile'
import { checkLines, matchLine, nameTokens, namesFromText, seizedPersons } from '../src/lib/seizure'
import { emptyDb, importJson } from '../src/lib/store'
import type { Seizure } from '../src/lib/types'

const S = (name: string, x: Partial<Seizure> = {}): Seizure => ({ id: name, name, files: [], addedAt: '2026-11-30', ...x })

test('spelling variants of a name reduce to the same tokens', () => {
  expect(nameTokens('السيد أحمدُ عبد الله إبراهيم أبو زيد')).toEqual(['احمد', 'عبدالله', 'ابراهيم', 'ابوزيد'])
  expect(nameTokens('فاطمة بنت مصطفى')).toEqual(nameTokens('فاطمه مصطفي'))
})

test('every name of the recorded name, in order, is a full match wherever it sits in the line', () => {
  expect(matchLine(S('أحمد محمود سعيد عودة'), '12  احمد محمود سعيد عوده  قلقيلية  0599')).toBe('exact')
  expect(matchLine(S('أحمد محمود عودة'), 'السيد أحمد محمود عودة المحترم')).toBe('exact')
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'ليلى حسن خالد نزال')).toBeNull()
})

test('three names in common is orange: a shorter form of the name, or a close relative', () => {
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'أحمد محمود عودة')).toBe('three') // the list drops a middle name
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'خالد محمود سعيد عودة')).toBe('three') // a brother
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'أحمد محمود سعيد شبيطة')).toBe('three')
})

test('two names in common is yellow, and one name alone is nothing', () => {
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'أحمد خالد يوسف عودة')).toBe('two')
  expect(matchLine(S('أحمد عودة'), 'السيد أحمد عودة المحترم')).toBe('two') // a two-part name can never be more than two
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'أحمد خالد يوسف نزال')).toBeNull()
  // names far apart in a paragraph belong to different people
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'حضر أحمد نزال وتغيّب كل من خالد يوسف وسامي حسن وليلى داود ثم حضر السيد عودة')).toBeNull()
})

test('an identity number settles it whatever the spelling', () => {
  expect(matchLine(S('أحمد محمود عودة', { idNo: '912345678' }), 'احمد م. عوده 912345678')).toBe('exact')
  expect(matchLine(S('أحمد محمود عودة', { idNo: '912345678' }), 'خالد يوسف 9123456789')).toBeNull()
})

test('checking a list skips lifted seizures and puts the surest matches first', () => {
  const hits = checkLines([S('أحمد محمود سعيد عودة'), S('سامي خليل نزال حسن', { lifted: true }), S('منى يوسف داود عمر')], textLines('منى يوسف خالد نزال\nسامي خليل نزال حسن\nأحمد محمود سعيد عودة\nمنى يوسف داود\nليلى حسن'))
  expect(hits.map(h => [h.seizure.name, h.level, h.where])).toEqual([['أحمد محمود سعيد عودة', 'exact', 'سطر 3'], ['منى يوسف داود عمر', 'three', 'سطر 4'], ['منى يوسف داود عمر', 'two', 'سطر 1']])
})

test('people already in the app are flagged', () => {
  const db = emptyDb(); db.persons = [{ id: 'a', name: 'أحمد محمود سعيد عودة', gender: 'm' }, { id: 'b', name: 'ليلى حسن', gender: 'f' }, { id: 'c', name: '', gender: 'm' }]
  db.seizures = [S('احمد محمود سعيد عوده')]
  expect([...seizedPersons(db)].map(([id, v]) => [id, v.level])).toEqual([['a', 'exact']])
})

test('names are suggested from a letter read on the device', () => {
  expect(namesFromText('إلى دائرة تسوية قلقيلية\nنعلمكم بإيقاع الحجز على أموال المدعو أحمد محمود سعيد عودة حامل هوية رقم 912345678 من سكان عزون\nوالمحكوم عليه: سامي خليل نزال وذلك بمبلغ 5000')).toEqual([{ name: 'أحمد محمود سعيد عودة', idNo: '912345678' }, { name: 'سامي خليل نزال', idNo: undefined }])
  expect(namesFromText('كتاب عادي بلا أسماء')).toEqual([])
})

test('rows are read from an Excel workbook and a Word document', () => {
  const xlsx = zipSync({
    'xl/sharedStrings.xml': strToU8('<sst><si><t>الاسم</t></si><si><t>أحمد محمود</t></si><si><r><t>سعيد </t></r><r><t>عودة</t></r></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="s"><v>2</v></c><c r="C2"><v>912345678</v></c><c r="D2" t="inlineStr"><is><t>عزون &amp; حجة</t></is></c></row><row r="3"><c r="A3"/></row></sheetData></worksheet>'),
  })
  expect(xlsxLines(xlsx)).toEqual([{ where: 'صف 1', text: 'الاسم' }, { where: 'صف 2', text: 'أحمد محمود سعيد عودة 912345678 عزون & حجة' }])
  const docx = zipSync({ 'word/document.xml': strToU8('<w:document><w:body><w:p><w:r><w:t>كشف الأسماء</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>أحمد</w:t></w:r><w:r><w:t xml:space="preserve"> محمود</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>عودة</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p></w:p></w:body></w:document>') })
  expect(docxLines(docx)).toEqual([{ where: 'فقرة 1', text: 'كشف الأسماء' }, { where: 'صف جدول 2', text: 'أحمد محمود عودة' }])
})

test('an older backup without seizures still loads', () => {
  const old = JSON.parse(JSON.stringify(emptyDb())); delete old.seizures
  expect(importJson(JSON.stringify(old)).seizures).toEqual([])
})

import { csvRows, xlsxRows } from '../src/lib/officefile'
import { alreadyListed, seizuresFromRows } from '../src/lib/seizure'
test('a sheet with headings becomes register rows, whatever order its columns are in', () => {
  const r = seizuresFromRows([['كشف المحجوز عليهم'], ['م', 'رقم الهوية', 'اسم المحجوز عليه', 'تاريخ الكتاب', 'رقم الكتاب', 'الجهة', 'المبلغ', 'مكان السكن', 'ملاحظات'],
    ['1', '912345678', 'أحمد محمود سعيد عودة', '15/11/2026', '512/2026', 'دائرة تنفيذ قلقيلية', '5000 شيكل', 'عزون', 'تحفظي'], ['2', '', 'سامي خليل نزال', '46341', '', '', '', '', ''], ['', '', 'المجموع', '', '', '', '', '', ''], ['3', '123', 'ليلى', '', '', '', '', '', '']])
  expect(r.headed).toBe(true); expect(r.skipped).toBe(2)
  expect(r.list).toEqual([{ name: 'أحمد محمود سعيد عودة', idNo: '912345678', date: '2026-11-15', number: '512/2026', source: 'دائرة تنفيذ قلقيلية', amount: '5000 شيكل', notes: 'تحفظي — مكان السكن: عزون' },
    { name: 'سامي خليل نزال', date: '2026-11-15' }]) // Excel keeps a date as a day count
})

test('a name split over columns is joined, and a sheet without headings is still read', () => {
  expect(seizuresFromRows([['الاسم الأول', 'اسم الأب', 'اسم الجد', 'اسم العائلة', 'الهوية'], ['أحمد', 'محمود', 'سعيد', 'عودة', '٩١٢٣٤٥٦٧٨']]).list).toEqual([{ name: 'أحمد محمود سعيد عودة', idNo: '912345678' }])
  const bare = seizuresFromRows([['1', 'أحمد محمود سعيد عودة', '912345678'], ['2', 'منى يوسف داود', '987654321']])
  expect(bare.headed).toBe(false); expect(bare.list).toEqual([{ name: 'أحمد محمود سعيد عودة', idNo: '912345678' }, { name: 'منى يوسف داود', idNo: '987654321' }])
})

test('someone already in the register is not added twice', () => {
  const have = [S('أحمد محمود سعيد عودة', { idNo: '912345678' }), S('منى يوسف داود', { number: '7/2026' })]
  expect(alreadyListed(have, { name: 'احمد محمود عوده', idNo: '912345678' })).toBe(true)
  expect(alreadyListed(have, { name: 'منى يوسف داود', number: '7/2026' })).toBe(true); expect(alreadyListed(have, { name: 'منى يوسف داود', number: '9/2026' })).toBe(false)
  expect(alreadyListed(have, { name: 'أحمد محمود سعيد عودة', idNo: '111111111' })).toBe(false)
  // a second letter against the same person is a second seizure
  expect(alreadyListed([S('أحمد محمود عودة', { idNo: '912345678', number: '512/2026' })], { name: 'أحمد محمود عودة', idNo: '912345678', number: '600/2026' })).toBe(false)
})

test('cells keep their columns when read from Excel and from CSV', () => {
  const xlsx = zipSync({ 'xl/sharedStrings.xml': strToU8('<sst><si><t>الاسم</t></si><si><t>الهوية</t></si><si><t>أحمد محمود عودة</t></si></sst>'),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>912345678</v></c></row><row r="3"/></sheetData></worksheet>') })
  expect(xlsxRows(xlsx)).toEqual([['الاسم', '', 'الهوية'], ['أحمد محمود عودة', '', '912345678']])
  expect(csvRows('\ufeffالاسم,ملاحظات\r\n"عودة, أحمد محمود","قال ""لا"""\n\nمنى يوسف,')).toEqual([['الاسم', 'ملاحظات'], ['عودة, أحمد محمود', 'قال "لا"'], ['منى يوسف', '']])
  expect(csvRows('الاسم;الهوية\nأحمد محمود;912345678')).toEqual([['الاسم', 'الهوية'], ['أحمد محمود', '912345678']])
})
