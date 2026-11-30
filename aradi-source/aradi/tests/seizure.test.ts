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

test('a full name is an exact match wherever it sits in the line', () => {
  expect(matchLine(S('أحمد محمود سعيد عودة'), '12  احمد محمود سعيد عوده  قلقيلية  0599')).toBe('exact')
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'محمود أحمد سعيد عودة')).toBeNull()
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'أحمد سعيد محمود شبيطة')).toBeNull()
})

test('shorter and longer forms of the same name are a likely match', () => {
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'أحمد محمود عودة')).toBe('likely') // the list drops a middle name
  expect(matchLine(S('أحمد محمود عودة'), 'أحمد محمود سعيد عودة')).toBe('likely') // the list has one more
  expect(matchLine(S('أحمد عودة'), 'السيد أحمد عودة المحترم')).toBe('likely') // two parts only: many share it
  expect(matchLine(S('أحمد محمود سعيد عودة'), 'أحمد خالد يوسف عودة')).toBeNull()
})

test('an identity number settles it whatever the spelling', () => {
  expect(matchLine(S('أحمد محمود عودة', { idNo: '912345678' }), 'احمد م. عوده 912345678')).toBe('exact')
  expect(matchLine(S('أحمد محمود عودة', { idNo: '912345678' }), 'خالد يوسف 9123456789')).toBeNull()
})

test('checking a list skips lifted seizures and puts sure matches first', () => {
  const hits = checkLines([S('أحمد محمود سعيد عودة'), S('سامي خليل نزال حسن', { lifted: true }), S('منى يوسف داود')], textLines('منى يوسف خالد داود\nسامي خليل نزال حسن\nأحمد محمود سعيد عودة\nليلى حسن'))
  expect(hits.map(h => [h.seizure.name, h.level, h.where])).toEqual([['أحمد محمود سعيد عودة', 'exact', 'سطر 3'], ['منى يوسف داود', 'likely', 'سطر 1']])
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
