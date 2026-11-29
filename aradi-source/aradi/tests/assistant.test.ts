import { expect, test } from 'vitest'
import { ask, wordsToDigits } from '../src/lib/assistant'
import type { Doc } from '../src/lib/types'
import { world } from './helpers'

function setup() {
  const w = world()
  w.person('مالك', 'm', '1980-01-01'); w.estate('مالك', [['فاطمة حسن', 'wife'], ['خالد', 'son']])
  w.parcel({ id: 'p1', locality: 'عزموط', blockNo: '11', parcelNo: '23', owners: [{ personId: 'مالك', share: '1' }] })
  const doc = (x: Partial<Doc>): Doc => ({ id: 'd', kind: 'objection', source: 'settlement', serial: 1, receivedAt: '2026-11-01', needsReply: true, replied: false, files: [], ...x })
  w.db.docs.push(doc({ id: 'a', number: '45/2026', replyDue: '2026-11-10', nextHearing: '2026-11-18', blockNo: '11', parcelNo: '23', subject: 'اعتراض على الحدود' }),
    doc({ id: 'b', kind: 'urgent', number: '12/2026', replyDue: '2026-11-30', source: 'firstInstance' }), doc({ id: 'c', kind: 'decision', serial: 1, needsReply: false, text: 'قرار برد دعوى الشفعة' }))
  return w.db
}
const NOW = '2026-11-15'

test('spoken numbers become digits', () => {
  expect(wordsToDigits('قطعة ثلاثة وعشرين حوض أحد عشر')).toBe('قطعه 23 حوض 11')
  expect(wordsToDigits('اعتراض خمسة وأربعين')).toBe('اعتراض 45')
  expect(wordsToDigits('مئة وخمسة وعشرين')).toBe('125'); expect(wordsToDigits('ثلاث مئة')).toBe('300'); expect(wordsToDigits('خمسة عشر')).toBe('15')
  expect(wordsToDigits('واحد واحد')).toBe('1 1'); expect(wordsToDigits('واحد وعشرين')).toBe('21'); expect(wordsToDigits('ولد وبنت')).toBe('ولد وبنت')
})

test('status questions', () => {
  const db = setup()
  expect(ask(db, 'ما الكتب المتأخرة؟', NOW)).toMatchObject({ actions: [{ href: '#/doc/a' }] })
  expect(ask(db, 'الكتب اللي بانتظار الرد', NOW).actions.map(a => a.href)).toEqual(['#/doc/a', '#/doc/b'])
  expect(ask(db, 'جلسات هذا الأسبوع', NOW).text).toContain('2026-11-18')
  expect(ask(db, 'جلسات اليوم', NOW).text).toContain('لا جلسات')
  expect(ask(db, 'كم اعتراض عندي', NOW).text).toContain('الاعتراضات: 1')
  expect(ask(db, 'الطلبات المستعجلة المتأخرة', NOW).text).toContain('لا كتب متأخرة')
})

test('lookups by number, parcel and name', () => {
  const db = setup()
  expect(ask(db, 'اعتراض رقم ٤٥/٢٠٢٦', NOW).actions[0]).toMatchObject({ href: '#/doc/a' })
  expect(ask(db, 'اعتراض 99/2026', NOW).text).toContain('لا يوجد')
  const p = ask(db, 'حصص قطعة ثلاثة وعشرين حوض أحد عشر', NOW)
  expect(p.text).toContain('فاطمة حسن: 1/8'); expect(p.text).toContain('خالد: 7/8'); expect(p.text).toContain('45/2026')
  expect(ask(db, 'افتح قطعة 23', NOW).go).toBe('parcel/p1')
  expect(ask(db, 'قطعة 500', NOW).text).toContain('لا توجد')
  expect(ask(db, 'ماذا تملك فاطمة؟', NOW).text).toContain('1/8 (12.50%) في عزموط')
  expect(ask(db, 'ابحث عن الشفعة', NOW).actions[0]).toMatchObject({ href: '#/doc/c' })
  expect(ask(db, 'زرافة', NOW).text).toContain('لم أجد')
})

test('navigation, help and the confirm-first reply command', () => {
  const db = setup()
  db.postings.push({ id: 'x', locality: 'عزون', blockNo: '5', kind: 'rights', postedAt: '2026-11-10', source: 'manual' }, { id: 'y', locality: 'حجة', blockNo: '2', kind: 'claims', postedAt: '2026-09-01', source: 'manual' })
  expect(ask(db, 'الأحواض المعلقة في عزون', NOW).text).toContain('حوض 5'); expect(ask(db, 'الأحواض المعلقة في عزون', NOW).text).not.toContain('حوض 2')
  expect(ask(db, 'شو تعلق؟', NOW).text).toContain('(2)'); expect(ask(db, 'الأحواض المعلقة في جيوس', NOW).text).toContain('لا أحواض'); expect(ask(db, 'افتح التقارير', NOW).go).toBe('reports')
  expect(ask(db, 'افتح المواعيد', NOW)).toMatchObject({ go: 'agenda' }); expect(ask(db, 'روح على الأرشيف', NOW)).toMatchObject({ go: 'archive' })
  expect(ask(db, 'مساعدة', NOW).text).toContain('جرّب'); expect(ask(db, '  ', NOW).actions).toEqual([]); expect(ask(db, 'في عن من', NOW).text).toContain('لم أفهم')
  const r = ask(db, 'تم الرد على اعتراض خمسة وأربعين / 2026', NOW)
  expect(r.actions[0].do).toEqual({ type: 'replied', docId: 'a' }); expect(db.docs[0].replied).toBe(false)
  expect(ask(db, 'تم الرد على الاعتراض', NOW).text).toContain('اذكر رقم')
})
