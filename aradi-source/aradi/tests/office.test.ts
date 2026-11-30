import { expect, test } from 'vitest'
import { detectMonth, detectOffice, filterPostings, isOpen, missingOffices, monthCsv, monthTable, monthWord, objectionEnds, parsePost, postingStats, suggestValues, yearTable } from '../src/lib/office'
import { emptyDb, exportJson, importJson } from '../src/lib/store'
import type { Posting } from '../src/lib/types'

const TOWNS = emptyDb().settings.localities

test('reads blocks, town, kind and date from an announcement', () => {
  const rows = parsePost(`دائرة تسوية أراضي محافظة قلقيلية\nتعلن عن تعليق جدول الحقوق للحوض رقم (5) المسمى خلة الدالية من أراضي عزون بتاريخ ١٢/١١/٢٠٢٦ ولمدة ثلاثين يوماً`, TOWNS, '2026-11-29')
  expect(rows).toEqual([{ locality: 'عزون', blockNo: '5', blockName: 'خلة الدالية', kind: 'rights', postedAt: '2026-11-12' }])
  const many = parsePost('تعليق جداول الادعاءات للأحواض رقم 3، 4 و 7 من أراضي كفر ثلث', TOWNS, '2026-11-29')
  expect(many.map(r => [r.locality, r.blockNo, r.kind, r.postedAt])).toEqual([['كفر ثلث', '3', 'claims', '2026-11-29'], ['كفر ثلث', '4', 'claims', '2026-11-29'], ['كفر ثلث', '7', 'claims', '2026-11-29']])
  expect(parsePost('تهنئة بمناسبة العيد', TOWNS)).toEqual([]); expect(parsePost('', TOWNS)).toEqual([])
  expect(parsePost('حوض 9 من أراضي بلدة مجهولة', TOWNS, '2026-01-01')[0]).toMatchObject({ blockNo: '9', kind: 'other' })
})

test('filters and statistics over a date range', () => {
  const p = (x: Partial<Posting>): Posting => ({ id: Math.random().toString(), locality: 'عزون', blockNo: '1', kind: 'rights', postedAt: '2026-11-01', source: 'manual', ...x })
  const list = [p({}), p({ blockNo: '2', postedAt: '2026-11-20' }), p({ locality: 'حجة', kind: 'claims', postedAt: '2026-10-05' }), p({ locality: 'حجة', kind: 'announcement', postedAt: '2026-11-25' })]
  expect(filterPostings(list, { from: '2026-11-01', to: '2026-11-30' }).map(x => x.postedAt)).toEqual(['2026-11-25', '2026-11-20', '2026-11-01'])
  expect(filterPostings(list, { locality: 'حجة', kind: 'claims' })).toHaveLength(1)
  const s = postingStats(list, 30, '2026-11-29')
  expect(s).toMatchObject({ total: 4, open: 2, localities: 2 }); expect(s.byLocality).toEqual([['عزون', 2], ['حجة', 2]])
  expect(isOpen(list[0], 30, '2026-12-01')).toBe(true); expect(isOpen(list[0], 30, '2026-12-02')).toBe(false)
})

test('monthly reports: recognising a scan and adding the offices up', () => {
  const db = emptyDb(); const { offices, indicators } = db.settings
  const scan = `هيئة تسوية الأراضي\nمكتب تسوية كفر ثلث\nالتقرير الشهري عن شهر تشرين الأول لسنة 2026\nعدد القطع المنجزة 120\nالادعاءات المستلمة: ٤٥\nعدد المراجعين 1,250\nبند غير معروف 7`
  expect(detectOffice(scan, offices)).toBe('مكتب كفر ثلث'); expect(detectMonth(scan)).toBe('2026-10')
  expect(detectMonth('تقرير شهر 3/2026')).toBe('2026-03'); expect(detectMonth('شهر آب 2025')).toBe('2025-08'); expect(detectMonth('كتاب بلا تاريخ')).toBeUndefined()
  expect(detectOffice('مكتب نابلس', offices)).toBeUndefined()
  expect(suggestValues(scan, indicators)).toEqual({ parcels: 120, claims: 45, visitors: 1250 })

  // A ruled table read cell by cell: label, then its number alone on the next line; a missed number must not borrow the next row's.
  expect(suggestValues('القطع المنجزة\n137\n\nالادعاءات المستلمة\n52\nالاعتراضات المقدمة\nالأحواض المنجزة\nالمراجعون\n310', indicators)).toEqual({ parcels: 137, claims: 52, visitors: 310 })
  db.reports.push({ id: 'a', office: offices[0], month: '2026-10', values: { parcels: 100, claims: 10 }, files: [], notes: 'نقص في المساحين' }, { id: 'b', office: offices[1], month: '2026-10', values: { parcels: 120 }, files: [] }, { id: 'c', office: offices[0], month: '2026-11', values: { parcels: 50 }, files: [] })
  const row = monthTable(db, '2026-10').find(r => r.ind.id === 'parcels')!
  expect(row.cells).toEqual([100, 120, undefined, undefined]); expect(row.total).toBe(220)
  expect(missingOffices(db, '2026-10')).toEqual([offices[2], offices[3]])
  const year = yearTable(db, '2026').find(r => r.ind.id === 'parcels')!
  expect(year.months[9]).toBe(220); expect(year.months[10]).toBe(50); expect(year.months[0]).toBeUndefined(); expect(year.total).toBe(270)
  expect(yearTable(db, '2026', offices[1]).find(r => r.ind.id === 'parcels')!.total).toBe(120)
  expect(monthCsv(db, '2026-10').split('\r\n')[1]).toBe('القطع المنجزة,100,120,,,220')
  db.monthNotes['2026-10'] = 'سير العمل <جيد>'
  const doc = monthWord(db, '2026-10'); expect(doc).toContain('تشرين الأول 2026'); expect(doc).toContain('سير العمل &lt;جيد&gt;'); expect(doc).toContain('نقص في المساحين'); expect(doc).toContain('مكاتب لم يرد تقريرها')
})

test('older backups gain the new registers', () => {
  const old = JSON.parse(exportJson(emptyDb())); delete old.postings; delete old.reports; delete old.monthNotes; delete old.settings.offices; delete old.settings.links
  const db = importJson(JSON.stringify(old))
  expect(db.postings).toEqual([]); expect(db.reports).toEqual([]); expect(db.monthNotes).toEqual({}); expect(db.settings.offices).toHaveLength(4); expect(db.settings.postingDays).toBe(30)
})

test('an announcement gives the quarter and the last day for objections when it states them', () => {
  const rows = parsePost('تعلن دائرة تسوية قلقيلية عن تعليق جدول الحقوق للحوض رقم (5) المسمى خلة الدالية، الحي رقم (2) المسمى الحارة الشرقية من أراضي عزون بتاريخ 10/11/2026\nوتنتهي مدة الاعتراض بتاريخ 10/12/2026', ['عزون', 'حجة'], '2026-11-30')
  expect(rows).toEqual([{ locality: 'عزون', blockNo: '5', blockName: 'خلة الدالية', kind: 'rights', postedAt: '2026-11-10', quarterNo: '2', quarter: 'الحارة الشرقية', endsAt: '2026-12-10' }])
  expect(objectionEnds({ ...rows[0], id: 'x', source: 'manual' }, 30)).toBe('2026-12-10')
  expect(objectionEnds({ ...rows[0], id: 'x', source: 'manual', endsAt: undefined }, 14)).toBe('2026-11-24')
  expect(parsePost('تعليق جدول الحقوق للحوض رقم 7 من أراضي حجة بتاريخ 1/11/2026', ['عزون', 'حجة'], '2026-11-30')[0]).toEqual({ locality: 'حجة', blockNo: '7', blockName: undefined, kind: 'rights', postedAt: '2026-11-01' })
})

import { dedupePostings, mergeTable, sameTable } from '../src/lib/office'
const P = (x: Partial<Posting>): Posting => ({ id: 'x', locality: 'عزون', blockNo: '24', kind: 'rights', postedAt: '2026-11-12', source: 'authority', ...x })
test('a table told by the site and by a Facebook post is one table', () => {
  expect(sameTable(P({ quarterNo: '2' }), P({ source: 'facebook', postedAt: '2026-11-15', locality: ' عزون' }))).toBe(true) // the post leaves the quarter out, three days later
  expect(sameTable(P({ quarterNo: '2', source: 'facebook' }), P({ quarterNo: '3' }))).toBe(false)
  expect(sameTable(P({ link: 'a.pdf' }), P({ link: 'b.pdf', postedAt: '2026-11-13' }))).toBe(false) // two files on the site are two tables
  expect(sameTable(P({ link: 'a.pdf' }), P({ link: 'a.pdf' }))).toBe(true)
  expect(sameTable(P({ source: 'manual' }), P({ postedAt: '2026-12-20' }))).toBe(false) // a later posting of the same block is another table
  expect(sameTable(P({ source: 'manual' }), P({ locality: 'حجة' }))).toBe(false); expect(sameTable(P({ source: 'manual' }), P({ kind: 'claims' }))).toBe(false)
  expect(sameTable(P({ blockNo: '', source: 'manual' }), P({ blockNo: '', source: 'manual' }))).toBe(false) // empty rows being typed are not each other
  expect(sameTable(P({ locality: 'فلامية', source: 'facebook' }), P({ locality: 'فلاميه' }))).toBe(true)
})

test('of two tellings the authority one is kept and completed from the other', () => {
  const site = P({ id: 's', quarterNo: '2', link: 'https://docs/x.pdf' }), post = P({ id: 'f', source: 'facebook', postedAt: '2026-11-14', blockName: 'خلة الدالية', endsAt: '2026-12-14', link: 'https://fb/post', notes: 'من المنشور' })
  const want = { ...site, blockName: 'خلة الدالية', endsAt: '2026-12-14', notes: 'من المنشور' }
  expect(mergeTable(site, post)).toEqual(want); expect(mergeTable(post, site)).toEqual(want)
  const r = dedupePostings([post, P({ id: 'o', blockNo: '9' }), site, P({ id: 'm', source: 'manual' })])
  expect(r.merged).toBe(2); expect(r.list.map(p => [p.id, p.blockNo])).toEqual([['s', '24'], ['o', '9']])
  expect(dedupePostings([site, P({ id: 'q3', quarterNo: '3' }), P({ id: 'again', quarterNo: '2', link: 'https://docs/y.pdf' })]).merged).toBe(0)
})
