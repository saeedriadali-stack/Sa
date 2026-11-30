import { PDFDocument } from 'pdf-lib'
import { expect, test } from 'vitest'
import { pageCount, planLetters, splitPdf } from '../src/lib/pdfsplit'

test('a clean proposal is kept, with attachments marked only inside the letter', () => {
  expect(planLetters([{ firstPage: 1, lastPage: 3, attachmentsFrom: 2, title: ' مشروحات 45/2026 ' }, { firstPage: 4, lastPage: 4, attachmentsFrom: 0 }, { firstPage: 5, lastPage: 7, attachmentsFrom: 9 }], 7))
    .toEqual([{ firstPage: 1, lastPage: 3, attachmentsFrom: 2, title: 'مشروحات 45/2026' }, { firstPage: 4, lastPage: 4, attachmentsFrom: undefined, title: undefined }, { firstPage: 5, lastPage: 7, attachmentsFrom: undefined, title: undefined }])
})

test('pages nobody claimed stay with the letter before them', () => {
  expect(planLetters([{ firstPage: 4, lastPage: 5 }, { firstPage: 1, lastPage: 2 }], 8)).toEqual([
    { firstPage: 1, lastPage: 3, attachmentsFrom: 3, title: undefined }, { firstPage: 4, lastPage: 8, attachmentsFrom: 6, title: undefined }])
})

test('a proposal that could cut the file wrongly is refused', () => {
  expect(planLetters([{ firstPage: 1, lastPage: 3 }, { firstPage: 3, lastPage: 5 }], 5)).toBeNull() // overlap
  expect(planLetters([{ firstPage: 2, lastPage: 5 }], 5)).toBeNull() // first page belongs to nothing
  expect(planLetters([{ firstPage: 1, lastPage: 9 }], 5)).toBeNull() // beyond the file
  expect(planLetters([{ firstPage: 3, lastPage: 1 }], 5)).toBeNull()
  expect(planLetters([], 5)).toBeNull()
})

test('each letter becomes its own PDF with its own pages', async () => {
  const src = await PDFDocument.create(); for (let i = 1; i <= 5; i++) src.addPage([200 + i, 300])
  const file = new File([await src.save() as BlobPart], 'وارد.pdf', { type: 'application/pdf' })
  expect(await pageCount(file)).toBe(5)
  const parts = await splitPdf(file, planLetters([{ firstPage: 1, lastPage: 2 }, { firstPage: 3, lastPage: 5, attachmentsFrom: 4 }], 5)!)
  expect(parts.map(p => p.name)).toEqual(['وارد — كتاب 1 (ص 1–2).pdf', 'وارد — كتاب 2 (ص 3–5).pdf'])
  const second = await PDFDocument.load(await parts[1].arrayBuffer())
  expect(second.getPages().map(p => p.getWidth())).toEqual([203, 204, 205])
})

import { lettersFromPages, parseRanges } from '../src/lib/pdfsplit'
test('a page-by-page reading becomes letters, each with its attachments', () => {
  const L = (page: number, role: 'start' | 'continuation' | 'attachment', caseNumber = '') => ({ page, role, caseNumber })
  // three objections in one scan: 2 pages + 1 attachment, 1 page, 1 page + 2 attachments
  expect(lettersFromPages([L(1, 'start', '45/2026'), L(2, 'continuation'), L(3, 'attachment'), L(4, 'start', '46/2026'), L(5, 'start', '47/2026'), L(6, 'attachment'), L(7, 'attachment')], 7))
    .toEqual([{ firstPage: 1, lastPage: 3, attachmentsFrom: 3 }, { firstPage: 4, lastPage: 4 }, { firstPage: 5, lastPage: 7, attachmentsFrom: 6 }])
  // a covering letter and the objection it forwards carry the same number: one paper
  expect(lettersFromPages([L(1, 'start', '45/2026'), L(2, 'start', '45 / 2026'), L(3, 'continuation'), L(4, 'start', '46-2026')], 4)).toEqual([{ firstPage: 1, lastPage: 3, attachmentsFrom: 2 }, { firstPage: 4, lastPage: 4 }])
  // the first page opens a letter whatever it was called; unnumbered starts stay separate
  expect(lettersFromPages([L(1, 'attachment'), L(2, 'start'), L(3, 'start')], 3)).toEqual([{ firstPage: 1, lastPage: 1 }, { firstPage: 2, lastPage: 2 }, { firstPage: 3, lastPage: 3 }])
  expect(lettersFromPages([L(1, 'start'), L(3, 'start')], 3)).toBeNull() // page 2 was never read
})

test('ranges typed by hand are understood, or refused', () => {
  expect(parseRanges('1-3، 4–6 , ٧', 7)).toEqual([{ firstPage: 1, lastPage: 3, attachmentsFrom: undefined, title: undefined }, { firstPage: 4, lastPage: 6, attachmentsFrom: undefined, title: undefined }, { firstPage: 7, lastPage: 7, attachmentsFrom: undefined, title: undefined }])
  expect(parseRanges('1-2, 5-6', 6)!.map(l => [l.firstPage, l.lastPage])).toEqual([[1, 4], [5, 6]]) // pages left out stay with the letter before
  expect(parseRanges('2-3, 4', 4)).toBeNull(); expect(parseRanges('1-3, 3-4', 4)).toBeNull(); expect(parseRanges('abc', 4)).toBeNull(); expect(parseRanges('1-9', 4)).toBeNull()
})
