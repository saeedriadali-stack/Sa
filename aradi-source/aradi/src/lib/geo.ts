import type { Parcel } from './types'

/** Where a parcel can be looked up on a map. A provider with real in-app search can replace this later. */
export interface ParcelLocator { name: string; url(p: Parcel): string }

const REGISTRY_LABEL = { maliya: 'أراضي مالية', jordanian: 'تسوية أردنية', palestinian: 'تسوية فلسطينية' } as const
/** Everything needed to find the parcel on a map, in the order one types it. */
export const parcelRef = (p: Parcel) =>
  [p.registry && REGISTRY_LABEL[p.registry], p.governorate, p.locality, p.blockNo && `حوض ${p.blockNo}${p.blockName ? ` (${p.blockName})` : ''}`, p.quarter && `حي ${p.quarter}`, p.parcelNo && `قطعة ${p.parcelNo}`]
    .filter(Boolean).join(' — ')

/** A saved position: Palestine-grid metres as GeoPST's map uses them, or latitude/longitude. */
export type Spot = { kind: 'grid'; x: number; y: number; z?: number } | { kind: 'latlon'; lat: number; lon: number }
/**
 * Reads what the user pasted back from a map: a GeoPST link (…?x=…&y=…&z=…), a pair of grid coordinates,
 * or a latitude/longitude pair. Anything else is null.
 */
export function parseSpot(text: string | undefined): Spot | null {
  const t = (text ?? '').trim().replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660))
  if (!t) return null
  const q = /[?&]x=(-?\d+(?:\.\d+)?)[^#]*?[?&]y=(-?\d+(?:\.\d+)?)(?:[^#]*?[?&]z=(\d+(?:\.\d+)?))?/.exec(t)
  if (q) return { kind: 'grid', x: Number(q[1]), y: Number(q[2]), z: q[3] ? Number(q[3]) : undefined }
  const m = /^(-?\d+(?:\.\d+)?)\s*[,،;\s]\s*(-?\d+(?:\.\d+)?)$/.exec(t)
  if (!m) return null
  const a = Number(m[1]), b = Number(m[2])
  if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { kind: 'latlon', lat: a, lon: b }
  return a > 1000 && b > 1000 ? { kind: 'grid', x: a, y: b } : null
}

/**
 * GeoPST's map sits behind its own login and offers no public search API, so the app cannot search it.
 * It can open the map centred on a saved grid position, which GeoPST accepts as ?x=&y=&z= in its address.
 */
export const geopst: ParcelLocator = {
  name: 'GeoPST',
  url: p => { const s = parseSpot(p.link) ?? parseSpot(p.coords); return s?.kind === 'grid' ? `https://geopst.com/map?x=${s.x}&y=${s.y}${s.z !== undefined ? `&z=${s.z}` : ''}` : 'https://geopst.com/map' },
}
export const googleMaps = (p: Parcel) => { const s = parseSpot(p.coords); return s?.kind === 'latlon' ? `https://maps.google.com/?q=${s.lat},${s.lon}` : '' }

export interface SearchStep { label: string; value: string; hint?: string; missing?: boolean }
/**
 * The fields of GeoPST's «البحث العقاري» box, in its order. It has two tabs: settlement parcels
 * (governorate, community, block, quarter, parcel) and natural blocks, which stop at the block.
 */
export function geopstSteps(p: Parcel): { tab: string; note?: string; steps: SearchStep[] } {
  const natural = p.registry === 'maliya'
  const steps: SearchStep[] = [
    { label: 'اسم المحافظة', value: p.governorate, missing: !p.governorate },
    { label: 'اسم التجمع', value: p.locality, missing: !p.locality, hint: 'اختره من القائمة التي تظهر هناك؛ الاسم المكتوب بغير تهجئتهم لا يعطي نتيجة.' },
    { label: 'رقم الحوض', value: p.blockNo, missing: !p.blockNo, hint: p.blockName ? `اسمه: ${p.blockName}` : undefined },
  ]
  if (!natural) steps.push(
    { label: 'اسم الحي', value: p.quarter ?? '', hint: p.quarter ? undefined : 'إن عرضت الخانة هناك أحياءً للحوض فاختر الحي؛ بدونه تظهر قطع بالرقم نفسه من أحياء أخرى.' },
    { label: 'رقم القطعة', value: p.parcelNo, missing: !p.parcelNo })
  return {
    tab: natural ? 'أحواض طبيعية' : 'قطع أراضي التسوية',
    note: natural ? 'أراضي المالية غير مسوّاة، فالبحث في GeoPST يصل إلى الحوض الطبيعي فقط ولا يبحث برقم القطعة. حدّد القطعة داخل الحوض بالنظر ثم احفظ موضعها هنا.'
      : !p.registry ? 'حدّد نوع التسجيل أولاً لتعرف أي تبويب تختار هناك.' : undefined,
    steps,
  }
}
