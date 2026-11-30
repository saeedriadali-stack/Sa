import { expect, test } from 'vitest'
import { addDays, agenda, bucketOf, daysBetween, docTitle, docsCsv, holdHearing, nextSerial, statusOf } from '../src/lib/archive'
import { extract, findDates, normalize } from '../src/lib/extract'
import { emptyDb, exportJson, importJson } from '../src/lib/store'
import type { Doc } from '../src/lib/types'

const doc = (x: Partial<Doc>): Doc => ({ id: 'd', kind: 'objection', source: 'settlement', serial: 1, receivedAt: '2026-11-01', needsReply: true, replied: false, files: [], ...x })

test('reads an objection from the settlement court', () => {
  const r = extract(`دولة فلسطين
محكمة تسوية قلقيلية
اعتراض رقم ٤٥/٢٠٢٥
التاريخ: ١٢/١١/٢٠٢٦
المعترض: أحمد محمد
الموضوع: اعتراض على جدول الحقوق
قطعة رقم (23) حوض رقم (11) من أراضي عزون
وقد عُيّنت جلسة يوم الأحد الموافق 6/12/2026 للنظر في الاعتراض`)
  expect(r).toMatchObject({ kind: 'objection', source: 'settlement', number: '45/2025', date: '2026-11-12', nextHearing: '2026-12-06', blockNo: '11', parcelNo: '23', locality: 'عزون', subject: 'اعتراض على جدول الحقوق', sourceName: 'محكمة تسوية قلقيلية' })
  expect(extract('القطعة رقم )23( من الحوض رقم )11( من أراضي عزون الشمالية')).toEqual({ parcelNo: '23', blockNo: '11', locality: 'عزون' })
})

test('reads other kinds and sources', () => {
  expect(extract('محكمة بداية قلقيلية\nطلب مستعجل رقم 12/2026\nقرار في الطلب')).toMatchObject({ kind: 'urgent', source: 'firstInstance', number: '12/2026' })
  expect(extract('محكمة صلح قلقيلية\nقرار\nفي الدعوى رقم 300/2024 تقرر')).toMatchObject({ kind: 'decision', source: 'magistrate', number: '300/2024' })
  expect(extract('السيد مدير دائرة التسوية المحترم\nيرجى موافاتنا بمشروحاتكم حول القطعة رقم 7')).toMatchObject({ kind: 'annotation', parcelNo: '7' })
})

test('unreadable text yields nothing rather than guesses', () => {
  expect(extract('')).toEqual({})
  expect(extract('lorem ipsum 99/99/9999 ###')).toEqual({})
  expect(normalize('إِلَى ٣ ـــ')).toBe('الي 3 ')
  expect(findDates('2026/3/5 و 31/2/26 و 40/1/2026').map(d => d.iso)).toEqual(['2026-03-05', '2026-02-31'])
})

test('reply status and numbering', () => {
  expect(statusOf(doc({ replyDue: '2026-11-10' }), '2026-11-11')).toBe('overdue')
  expect(statusOf(doc({ replyDue: '2026-11-10' }), '2026-11-08')).toBe('soon')
  expect(statusOf(doc({ replyDue: '2026-11-30' }), '2026-11-08')).toBe('pending')
  expect(statusOf(doc({}), '2026-11-08')).toBe('pending')
  expect(statusOf(doc({ replyDue: '2026-11-01', replied: true }), '2026-11-11')).toBe('replied')
  expect(statusOf(doc({ needsReply: false, replyDue: '2026-11-01' }), '2026-11-11')).toBe('none')
  expect(addDays('2026-12-25', 14)).toBe('2027-01-08'); expect(daysBetween('2026-11-29', '2026-12-01')).toBe(2)
  expect(docTitle(doc({ number: '45/2025' }))).toBe('اعتراض رقم 45/2025'); expect(docTitle(doc({ serial: 3, kind: 'annotation' }))).toBe('مشروحات — أرشيف 3')
  const db = emptyDb(); db.docs.push(doc({ serial: 4 }), doc({ kind: 'decision', serial: 9 }))
  expect(nextSerial(db, 'objection')).toBe(5); expect(nextSerial(db, 'urgent')).toBe(1)
})

test('older backups without an archive still load', () => {
  const old = JSON.parse(exportJson(emptyDb())); delete old.docs; delete old.settings.office; delete old.settings.replyDays
  const db = importJson(JSON.stringify(old))
  expect(db.docs).toEqual([]); expect(db.settings.replyDays.urgent).toBe(2); expect(db.settings.office.name).toBe('دائرة تسوية قلقيلية')
})

test('agenda, hearing log and register export', () => {
  const db = emptyDb()
  db.docs.push(doc({ id: 'a', replyDue: '2026-11-20', nextHearing: '2026-12-10', number: '1/2026', subject: 'حدود, وجيران' }),
    doc({ id: 'b', replyDue: '2026-11-05', replied: true, nextHearing: '2026-11-01' }), doc({ id: 'c', needsReply: false, nextHearing: '2026-11-15' }))
  expect(agenda(db, '2026-11-15').map(i => [i.doc.id, i.what, i.date])).toEqual([['c', 'hearing', '2026-11-15'], ['a', 'reply', '2026-11-20'], ['a', 'hearing', '2026-12-10']])
  expect(['2026-11-14', '2026-11-15', '2026-11-22', '2026-11-23'].map(d => bucketOf(d, '2026-11-15'))).toEqual(['late', 'today', 'week', 'later'])
  const d = db.docs[0]; holdHearing(d, ' أُجّلت '); holdHearing(d)
  expect(d.hearings).toEqual([{ date: '2026-12-10', note: 'أُجّلت' }]); expect(d.nextHearing).toBeUndefined()
  const lines = docsCsv(db, '2026-11-15').split('\r\n')
  expect(lines).toHaveLength(4); expect(lines[1]).toContain('"حدود, وجيران"'); expect(lines[1]).toContain('بانتظار الرد')
})

import { replyDeadline } from '../src/ingest'
test('the session held and the session to come are told apart by their wording', () => {
  const r = extract('محكمة تسوية قلقيلية\nالتاريخ: 5/11/2026\nقررت المحكمة في جلستها المنعقدة بتاريخ 3/11/2026 مخاطبتكم لتزويدنا بمشروحاتكم حول القطعة رقم 23 من الحوض رقم 11 قبل موعد الجلسة المقرر بتاريخ 24/11/2026')
  expect(r).toMatchObject({ kind: 'annotation', date: '2026-11-05', heldOn: '2026-11-03', nextHearing: '2026-11-24', beforeHearing: true })
  expect(extract('الرقم 45/2026\nتقرر تأجيل الدعوى إلى يوم الأحد الموافق 6/12/2026\nتحريراً في 12/11/2026')).toMatchObject({ date: '2026-11-12', nextHearing: '2026-12-06' })
  expect(extract('التاريخ 12/11/2026\nفي الجلسة المنعقدة بتاريخ 10/11/2026 تقرر رد الاعتراض')).toMatchObject({ date: '2026-11-12', heldOn: '2026-11-10' })
  expect(extract('التاريخ 12/11/2026\nفي الجلسة المنعقدة بتاريخ 10/11/2026 تقرر رد الاعتراض').nextHearing).toBeUndefined()
})

test('annotations are due the day before the coming session', () => {
  const d = (x: object) => ({ ...doc({ id: 'x', needsReply: true, replyDue: '2026-11-30', nextHearing: '2026-11-24' }), ...x })
  expect(replyDeadline(d({ kind: 'annotation' }))).toBe('2026-11-23')
  expect(replyDeadline(d({ kind: 'objection' }))).toBe('2026-11-30')
  expect(replyDeadline(d({ kind: 'objection' }), { beforeHearing: true })).toBe('2026-11-23')
  expect(replyDeadline(d({ kind: 'annotation', nextHearing: '2026-12-20' }))).toBe('2026-11-30') // the usual allowance is sooner
  expect(replyDeadline(d({ kind: 'annotation' }), { replyBy: '2026-11-18' })).toBe('2026-11-18')
  expect(replyDeadline(d({ kind: 'annotation', needsReply: false }))).toBeUndefined()
})
