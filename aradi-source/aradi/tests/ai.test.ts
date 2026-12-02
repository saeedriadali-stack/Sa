import { expect, test } from 'vitest'
import { docFromAi, postsFromAi, reportFromAi } from '../src/lib/ai'
import { emptyDb } from '../src/lib/store'

// The request itself needs a key and the network; what is tested here is that nothing malformed from a reply reaches the records.
test('a reply about a court paper keeps only well-formed values', () => {
  const d = docFromAi({ text: 'نص', kind: 'objection', source: 'settlement', sourceName: ' محكمة تسوية قلقيلية ', number: '45/2026', date: '2026-11-12', nextHearing: '12/12/2026',
    subject: '', parties: 'أحمد', locality: 'عزون', blockNo: '11', parcelNo: 'غير واضح', heldOn: '', replyBy: '', beforeHearing: false, requested: '', evidence: [], doubts: '' })
  expect(d).toMatchObject({ text: 'نص', kind: 'objection', source: 'settlement', sourceName: 'محكمة تسوية قلقيلية', number: '45/2026', date: '2026-11-12', nextHearing: undefined,
    subject: undefined, parties: 'أحمد', locality: 'عزون', blockNo: '11', parcelNo: undefined })
})

test('a reply about an office report is matched to known offices and rows only', () => {
  const { offices, indicators } = emptyDb().settings
  const r = reportFromAi({ text: 't', office: 'مكتب حجة', month: '2026-11', notes: '', values: [{ id: 'parcels', value: 137 }, { id: 'made-up', value: 5 }, { id: 'claims', value: -1 }, { id: 'blocks', value: 2 }] }, offices, indicators)
  expect(r).toEqual({ text: 't', office: 'مكتب حجة', month: '2026-11', values: { parcels: 137, blocks: 2 }, notes: undefined })
  expect(reportFromAi({ text: '', office: 'مكتب نابلس', month: '2026-13', notes: 'x', values: [] }, offices, indicators)).toMatchObject({ office: undefined, month: undefined, notes: 'x' })
})

test('a reply about an announcement drops rows without a block number', () => {
  const row = (x: object) => ({ locality: 'حجة', blockNo: '', blockName: '', quarterNo: '', quarter: '', kind: 'claims' as const, postedAt: '', endsAt: '', ...x })
  expect(postsFromAi({ text: '', rows: [row({ locality: ' عزون ', blockNo: '5', kind: 'rights', postedAt: '2026-11-12', quarterNo: '2', quarter: ' الحارة الشرقية ', endsAt: '2026-12-12' }), row({ blockName: 'x' }), row({ blockNo: '7', blockName: 'المرج', postedAt: 'أمس', endsAt: '2026-01-01', quarterNo: 'الثاني' })] }, '2026-11-29'))
    .toEqual([{ locality: 'عزون', blockNo: '5', blockName: undefined, quarterNo: '2', quarter: 'الحارة الشرقية', kind: 'rights', postedAt: '2026-11-12', endsAt: '2026-12-12' },
      { locality: 'حجة', blockNo: '7', blockName: 'المرج', quarterNo: undefined, quarter: undefined, kind: 'claims', postedAt: '2026-11-29', endsAt: undefined }]) // an end date before the posting is a misreading
})

test('a held session and the coming one are kept apart, with the sentences they came from', () => {
  const base = { text: '', kind: 'annotation' as const, source: 'settlement' as const, sourceName: '', number: '', subject: '', parties: '', locality: '', blockNo: '', parcelNo: '', replyBy: '', requested: 'تزويد المحكمة بالمشروحات', doubts: 'الختم يغطي الرقم' }
  const d = docFromAi({ ...base, date: '2026-11-05', heldOn: '2026-11-03', nextHearing: '2026-11-24', beforeHearing: true, evidence: [{ field: 'heldOn', quote: 'في جلستها المنعقدة بتاريخ 3/11/2026' }, { field: 'nextHearing', quote: ' ' }] })
  expect(d).toMatchObject({ heldOn: '2026-11-03', nextHearing: '2026-11-24', beforeHearing: true, requested: 'تزويد المحكمة بالمشروحات', evidence: 'الجلسة المنعقدة: «في جلستها المنعقدة بتاريخ 3/11/2026»\nغير مؤكد: الختم يغطي الرقم' })
  // A "held" session dated after the coming one is a misreading: it is dropped, not saved.
  expect(docFromAi({ ...base, date: '', heldOn: '2026-12-01', nextHearing: '2026-11-24', beforeHearing: false, evidence: [] }).heldOn).toBeUndefined()
})

import { reportsFromAi } from '../src/lib/ai'
test('a combined file of reports is taken office by office, with only well-formed figures', () => {
  const offices = ['مكتب عزون', 'مكتب حجة'], indicators = [{ id: 'parcels', label: 'القطع المنجزة' }, { id: 'claims', label: 'الادعاءات' }, { id: 'posted', label: 'الأحواض المعلقة', kind: 'list' as const, columns: ['البلد', 'الحوض', 'المساحة'] }]
  const one = (x: object) => ({ office: '', officeAsWritten: '', month: '2026-11', firstPage: 1, lastPage: 2, values: [], lists: [], extra: [], written: [], notes: '', doubts: '', ...x })
  const r = reportsFromAi({ reports: [
    one({ office: 'مكتب عزون', lists: [{ id: 'posted', rows: [['عزون', ' 24 ', '350', 'زائد'], ['', '', ''], ['عزون', '10']] }, { id: 'parcels', rows: [['x']] }], values: [{ id: 'parcels', value: 12 }, { id: 'unknown', value: 3 }, { id: 'claims', value: -1 }], extra: [{ label: ' المخططات ', value: 4 }, { label: '', value: 1 }], doubts: 'رقم الادعاءات غير واضح' }),
    one({ office: 'مكتب نابلس', officeAsWritten: 'مكتب تسوية جيوس', month: 'تشرين', firstPage: 3, lastPage: 9, values: [{ id: 'claims', value: 0 }] })] }, offices, indicators, 4)
  expect(r[0]).toEqual({ office: 'مكتب عزون', officeAsWritten: undefined, month: '2026-11', values: { parcels: 12 }, lists: { posted: [['عزون', '24', '350'], ['عزون', '10', '']] }, extra: [{ label: 'المخططات', value: 4 }], written: [], notes: undefined, doubts: 'رقم الادعاءات غير واضح', firstPage: 1, lastPage: 2 })
  expect(r[1]).toEqual({ office: undefined, officeAsWritten: 'مكتب تسوية جيوس', month: undefined, values: { claims: 0 }, lists: {}, extra: [], written: [], notes: undefined, doubts: undefined }) // pages beyond the file are not trusted
})

import { NO_CREDIT } from '../src/lib/ai'
test('the out-of-credit message tells the user what to do, in Arabic', () => { expect(NO_CREDIT).toContain('اشحن الرصيد'); expect(NO_CREDIT).toContain('Plans & Billing') })
