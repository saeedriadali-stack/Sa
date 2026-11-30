import { addDays, today } from './lib/archive'
import { emptyDb } from './lib/store'
import type { Db } from './lib/types'

/** A two-generation family on one mulk parcel, for trying the app out. */
export function sampleDb(): Db {
  const db = emptyDb()
  const P = (id: string, name: string, gender: 'm' | 'f', deathDate?: string) => { db.persons.push({ id, name, gender, deathDate, deceased: !!deathDate }) }
  P('s1', 'محمود سعيد الأحمد', 'm', '1978-03-12'); P('s2', 'فاطمة حسن الأحمد', 'f'); P('s3', 'خالد محمود الأحمد', 'm', '2004-09-01')
  P('s4', 'سعاد محمود الأحمد', 'f'); P('s5', 'ليلى خالد الأحمد', 'f'); P('s6', 'منى يوسف الأحمد', 'f')
  db.estates.push({ id: 'e1', personId: 's1', cert: { sharia: { number: '112/45/78', court: 'محكمة قلقيلية الشرعية', date: '1978-05-02', base: '24', use: true,
      rows: [{ personId: 's2', shares: '3' }, { personId: 's3', shares: '14' }, { personId: 's4', shares: '7' }] } }, exits: [],
    heirs: [{ id: 'h1', personId: 's2', rel: 'wife' }, { id: 'h2', personId: 's3', rel: 'son' }, { id: 'h3', personId: 's4', rel: 'daughter' }] })
  db.estates.push({ id: 'e2', personId: 's3', cert: {}, exits: [],
    heirs: [{ id: 'h4', personId: 's2', rel: 'mother' }, { id: 'h5', personId: 's6', rel: 'wife' }, { id: 'h6', personId: 's5', rel: 'daughter' }, { id: 'h7', personId: 's4', rel: 'sisterFull' }] })
  db.parcels.push({ id: 'p1', registry: 'jordanian', governorate: 'قلقيلية', locality: 'عزون', blockNo: '11', blockName: 'خلة الدالية', parcelNo: '23', area: 10000,
    landType: 'mulk', owners: [{ personId: 's1', share: '1' }], transfers: [], notes: 'مثال تجريبي — احذفه من الإعدادات.' })
  const t = today()
  const D = (x: Partial<Db['docs'][number]> & Pick<Db['docs'][number], 'id' | 'kind' | 'source' | 'serial' | 'receivedAt'>) => { db.docs.push({ needsReply: true, replied: false, files: [], ...x }) }
  D({ id: 'd1', kind: 'objection', source: 'settlement', serial: 1, number: '45/2026', receivedAt: addDays(t, -16), date: addDays(t, -18), replyDue: addDays(t, -2), nextHearing: addDays(t, 5),
    subject: 'اعتراض على جدول الحقوق', parties: 'سعاد محمود الأحمد', locality: 'عزون', blockNo: '11', parcelNo: '23', parcelId: 'p1' })
  D({ id: 'd2', kind: 'urgent', source: 'firstInstance', serial: 1, number: '12/2026', receivedAt: addDays(t, -1), replyDue: addDays(t, 1), nextHearing: addDays(t, 2), subject: 'طلب وقف أعمال التسوية مؤقتاً' })
  D({ id: 'd3', kind: 'annotation', source: 'magistrate', serial: 1, receivedAt: addDays(t, -3), replyDue: addDays(t, 4), subject: 'طلب مشروحات حول قطعة', blockNo: '7', parcelNo: '15' })
  D({ id: 'd4', kind: 'objection', source: 'settlement', serial: 2, number: '31/2026', receivedAt: addDays(t, -30), replyDue: addDays(t, -16), replied: true, repliedAt: addDays(t, -20), subject: 'اعتراض على الحدود', nextHearing: addDays(t, 12) })
  D({ id: 'd5', kind: 'decision', source: 'settlement', serial: 1, number: '18/2026', receivedAt: addDays(t, -6), needsReply: false, subject: 'قرار برد الاعتراض' })
  const m = t.slice(0, 7)
  db.postings.push({ id: 'b1', locality: 'عزون', blockNo: '5', blockName: 'خلة الدالية', kind: 'rights', postedAt: addDays(t, -10), source: 'facebook' },
    { id: 'b2', locality: 'عزون', blockNo: '6', kind: 'rights', postedAt: addDays(t, -10), source: 'facebook' },
    { id: 'b3', locality: 'كفر ثلث', blockNo: '3', kind: 'claims', postedAt: addDays(t, -45), source: 'authority' },
    { id: 'b4', locality: 'حجة', blockNo: '12', kind: 'rights', postedAt: addDays(t, -70), source: 'manual' })
  db.settings.offices.slice(0, 3).forEach((office, i) => db.reports.push({ id: 'r' + i, office, month: m, files: [], values: { parcels: 80 + i * 25, claims: 30 + i * 6, objections: 4 + i, blocks: 1 + i, posted: i, visitors: 210 + i * 40 } }))
  return db
}
