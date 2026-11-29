import { expect, test } from 'vitest'
import { computeParcel } from '../src/lib/parcel'
import { emptyDb, exportJson, importJson, toCsv } from '../src/lib/store'
import { world } from './helpers'

test('backup round trip and rejection of foreign files', () => {
  const w = world(); w.estate('أ', [['ب', 'son']]); w.parcel({ owners: [{ personId: 'أ', share: '1' }] })
  const text = exportJson(w.db)
  expect(importJson(text)).toEqual(w.db)
  for (const bad of ['not json', '{}', '[]', 'null', text.slice(0, text.length / 2), JSON.stringify({ ...emptyDb(), version: 2 }), JSON.stringify({ ...emptyDb(), persons: [{}] })])
    expect(() => importJson(bad)).toThrow(/نسخة|النسخة/)
})

test('csv has one line per holder', () => {
  const w = world(); w.estate('أ', [['ب', 'son'], ['ج,د', 'daughter']])
  const p = w.parcel({ area: 900, owners: [{ personId: 'أ', share: '1' }] })
  const lines = toCsv(w.db, p, computeParcel(w.db, p)).split('\r\n')
  expect(lines).toHaveLength(3)
  expect(lines[1]).toBe('ب,2/3,2,66.67%,600.00,')
  expect(lines[2]).toContain('"ج,د"')
})

test('the map reference names the land record first', async () => {
  const { parcelRef } = await import('../src/lib/geo')
  const w = world(); const p = w.parcel({ registry: 'maliya', blockName: 'خلة الدالية' })
  expect(parcelRef(p)).toBe('أراضي مالية — نابلس — عزموط — حوض 11 (خلة الدالية) — قطعة 23')
  expect(parcelRef({ ...p, registry: undefined })).toBe('نابلس — عزموط — حوض 11 (خلة الدالية) — قطعة 23')
})
