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

test('the map handoff follows GeoPST’s own search box and reopens a saved position', async () => {
  const { geopst, geopstSteps, googleMaps, parseSpot } = await import('../src/lib/geo')
  const w = world(); const p = w.parcel({ registry: 'palestinian', quarter: 'الغربي' })
  expect(geopstSteps(p)).toMatchObject({ tab: 'قطع أراضي التسوية', steps: [{ value: 'نابلس' }, { value: 'عزموط' }, { value: '11' }, { value: 'الغربي' }, { value: '23' }] })
  const maliya = geopstSteps({ ...p, registry: 'maliya' }); expect(maliya.tab).toBe('أحواض طبيعية'); expect(maliya.steps.map(s => s.label)).toEqual(['اسم المحافظة', 'اسم التجمع', 'رقم الحوض']); expect(maliya.note).toContain('الحوض الطبيعي فقط')
  expect(geopstSteps({ ...p, quarter: undefined }).steps[3].hint).toContain('أحياء'); expect(geopstSteps({ ...p, parcelNo: '' }).steps[4].missing).toBe(true)

  expect(parseSpot('https://geopst.com/map?x=150250.5&y=178400&z=13')).toEqual({ kind: 'grid', x: 150250.5, y: 178400, z: 13 })
  expect(parseSpot('١٥٠٢٥٠ ، ١٧٨٤٠٠')).toEqual({ kind: 'grid', x: 150250, y: 178400 }); expect(parseSpot('32.2211, 35.2544')).toEqual({ kind: 'latlon', lat: 32.2211, lon: 35.2544 })
  for (const bad of ['', 'https://geopst.com/map', 'قرب المسجد', '150250', '500, 600', undefined]) expect(parseSpot(bad)).toBeNull()
  expect(geopst.url(p)).toBe('https://geopst.com/map')
  expect(geopst.url({ ...p, coords: '150250, 178400' })).toBe('https://geopst.com/map?x=150250&y=178400')
  expect(geopst.url({ ...p, link: 'https://geopst.com/map?x=1500&y=1700&z=12', coords: '32.2, 35.2' })).toBe('https://geopst.com/map?x=1500&y=1700&z=12')
  expect(googleMaps({ ...p, coords: '32.2, 35.2' })).toBe('https://maps.google.com/?q=32.2,35.2'); expect(googleMaps(p)).toBe('')
})
