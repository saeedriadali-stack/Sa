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
  expect(postsFromAi({ text: '', rows: [{ locality: ' عزون ', blockNo: '5', blockName: '', kind: 'rights', postedAt: '2026-11-12' }, { locality: 'حجة', blockNo: '', blockName: 'x', kind: 'claims', postedAt: '' }, { locality: 'حجة', blockNo: '7', blockName: 'المرج', kind: 'claims', postedAt: 'أمس' }] }, '2026-11-29'))
    .toEqual([{ locality: 'عزون', blockNo: '5', blockName: undefined, kind: 'rights', postedAt: '2026-11-12' }, { locality: 'حجة', blockNo: '7', blockName: 'المرج', kind: 'claims', postedAt: '2026-11-29' }])
})

test('a held session and the coming one are kept apart, with the sentences they came from', () => {
  const base = { text: '', kind: 'annotation' as const, source: 'settlement' as const, sourceName: '', number: '', subject: '', parties: '', locality: '', blockNo: '', parcelNo: '', replyBy: '', requested: 'تزويد المحكمة بالمشروحات', doubts: 'الختم يغطي الرقم' }
  const d = docFromAi({ ...base, date: '2026-11-05', heldOn: '2026-11-03', nextHearing: '2026-11-24', beforeHearing: true, evidence: [{ field: 'heldOn', quote: 'في جلستها المنعقدة بتاريخ 3/11/2026' }, { field: 'nextHearing', quote: ' ' }] })
  expect(d).toMatchObject({ heldOn: '2026-11-03', nextHearing: '2026-11-24', beforeHearing: true, requested: 'تزويد المحكمة بالمشروحات', evidence: 'الجلسة المنعقدة: «في جلستها المنعقدة بتاريخ 3/11/2026»\nغير مؤكد: الختم يغطي الرقم' })
  // A "held" session dated after the coming one is a misreading: it is dropped, not saved.
  expect(docFromAi({ ...base, date: '', heldOn: '2026-12-01', nextHearing: '2026-11-24', beforeHearing: false, evidence: [] }).heldOn).toBeUndefined()
})
