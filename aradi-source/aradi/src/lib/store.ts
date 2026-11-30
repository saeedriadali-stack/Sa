import { toNumber, type Frac } from './frac'
import type { ParcelResult } from './parcel'
import { DEFAULT_SETTINGS, type Db, type Parcel } from './types'

const KEY = 'aradi-db-v1'
const settings = (x?: Partial<Db['settings']>): Db['settings'] => ({ ...DEFAULT_SETTINGS, ...x, office: { ...DEFAULT_SETTINGS.office, ...x?.office }, replyDays: { ...DEFAULT_SETTINGS.replyDays, ...x?.replyDays }, links: { ...DEFAULT_SETTINGS.links, ...x?.links } })
export const emptyDb = (): Db => ({ version: 1, persons: [], estates: [], parcels: [], docs: [], postings: [], reports: [], seizures: [], monthNotes: {}, settings: settings() })
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const exportJson = (db: Db, files?: Record<string, string>) => JSON.stringify({ app: 'aradi', exportedAt: new Date().toISOString(), ...db, ...(files ? { files } : {}) }, null, 2)
/** The uploaded papers carried inside a backup, if any. */
export function backupFiles(text: string): Record<string, string> {
  try { const f = JSON.parse(text)?.files; return f && typeof f === 'object' ? f : {} } catch { return {} }
}

/** Throws an Arabic message on anything that is not one of our backups; never returns a partial database. */
export function importJson(text: string): Db {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('الملف ليس نسخة احتياطية صالحة (تعذّرت قراءته).') }
  const o = raw as Partial<Db> | null
  if (!o || typeof o !== 'object' || o.version !== 1 || !Array.isArray(o.persons) || !Array.isArray(o.estates) || !Array.isArray(o.parcels))
    throw new Error('الملف ليس نسخة احتياطية من تطبيق «أراضي».')
  const ok = o.persons.every(p => p && typeof p.id === 'string' && typeof p.name === 'string')
    && o.estates.every(e => e && typeof e.personId === 'string' && Array.isArray(e.heirs))
    && o.parcels.every(p => p && typeof p.id === 'string' && Array.isArray(p.owners))
  if (!ok) throw new Error('النسخة الاحتياطية تالفة أو ناقصة.')
  return {
    version: 1, persons: o.persons,
    estates: o.estates.map(e => ({ ...e, cert: e.cert ?? {}, exits: e.exits ?? [] })),
    parcels: o.parcels.map(p => ({ ...p, transfers: p.transfers ?? [] })),
    docs: Array.isArray(o.docs) ? o.docs.filter(d => d && typeof d.id === 'string').map(d => ({ ...d, files: d.files ?? [] })) : [],
    postings: Array.isArray(o.postings) ? o.postings.filter(x => x && typeof x.id === 'string') : [],
    reports: Array.isArray(o.reports) ? o.reports.filter(x => x && typeof x.id === 'string').map(x => ({ ...x, values: x.values ?? {}, files: x.files ?? [] })) : [],
    seizures: Array.isArray(o.seizures) ? o.seizures.filter(x => x && typeof x.id === 'string' && typeof x.name === 'string').map(x => ({ ...x, files: x.files ?? [] })) : [],
    monthNotes: o.monthNotes && typeof o.monthNotes === 'object' ? o.monthNotes : {},
    settings: settings(o.settings),
  }
}

export function loadDb(): Db {
  try { const t = globalThis.localStorage?.getItem(KEY); return t ? importJson(t) : emptyDb() } catch { return emptyDb() }
}
export function saveDb(db: Db) { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(db)) } catch { /* storage full or blocked */ } }

const cell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export const fracText = (f: Frac) => (f.d === 1n ? `${f.n}` : `${f.n}/${f.d}`)
export const percent = (f: Frac) => (toNumber(f) * 100).toFixed(2) + '%'

export function toCsv(db: Db, parcel: Parcel, r: ParcelResult): string {
  const head = ['المالك', 'الحصة', `من أصل ${r.base}`, 'النسبة', 'المساحة م²', 'ملاحظة']
  const lines = r.holdings.map(h => [
    db.persons.find(p => p.id === h.personId)?.name ?? '', fracText(h.share), String((h.share.n * r.base) / h.share.d), percent(h.share),
    parcel.area ? (toNumber(h.share) * parcel.area).toFixed(2) : '', h.unsettled ? 'تركة غير محصورة' : '',
  ])
  return '﻿' + [head, ...lines].map(l => l.map(cell).join(',')).join('\r\n')
}
