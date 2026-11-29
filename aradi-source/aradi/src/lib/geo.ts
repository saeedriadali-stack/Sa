import type { Parcel } from './types'

/** Where a parcel can be looked up on a map. A provider with real in-app search can replace this later. */
export interface ParcelLocator { name: string; url(p: Parcel): string }

/** GeoPST's map sits behind its own login and offers no public search API, so we only hand the user over to it. */
export const geopst: ParcelLocator = { name: 'GeoPST', url: () => 'https://geopst.com/map' }

const REGISTRY_LABEL = { maliya: 'أراضي مالية', jordanian: 'تسوية أردنية', palestinian: 'تسوية فلسطينية' } as const
/** Everything needed to find the parcel on a map, in the order one types it. */
export const parcelRef = (p: Parcel) =>
  [p.registry && REGISTRY_LABEL[p.registry], p.governorate, p.locality, p.blockNo && `حوض ${p.blockNo}${p.blockName ? ` (${p.blockName})` : ''}`, p.quarter && `حي ${p.quarter}`, p.parcelNo && `قطعة ${p.parcelNo}`]
    .filter(Boolean).join(' — ')
