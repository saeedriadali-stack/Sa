export type Regime = 'sharia' | 'intiqal'
export type Gender = 'm' | 'f'
export type Rel =
  | 'husband' | 'wife' | 'son' | 'daughter' | 'father' | 'mother' | 'grandfather'
  | 'grandmotherPat' | 'grandmotherMat' | 'brotherFull' | 'sisterFull' | 'brotherPat' | 'sisterPat'
  | 'brotherMat' | 'sisterMat' | 'uncleFull' | 'unclePat'

export interface Person { id: string; name: string; gender: Gender; deceased?: boolean; deathDate?: string; notes?: string }

/** `via` is the id of another entry of the same estate; `rel` is then 'son' | 'daughter' of that entry's person. */
export interface HeirEntry { id: string; personId: string; rel: Rel; via?: string; predeceased?: boolean }

export interface CertRow { personId: string; shares: string }
export interface Certificate { number?: string; date?: string; court?: string; base?: string; rows: CertRow[]; use: boolean }

/** Takharuj: an heir leaves the estate; an empty `to` means all remaining heirs. */
export interface Exit { personId: string; to: string[] }

export interface Estate {
  id: string; personId: string; heirs: HeirEntry[]; wasiyya?: boolean
  cert: Partial<Record<Regime, Certificate>>; exits: Exit[]; seq?: number
}

export interface Owner { personId: string; share: string }
export interface Transfer { id: string; date: string; kind: 'sale' | 'gift'; fromId: string; toId: string; fraction: string }
export interface Parcel {
  id: string; governorate: string; locality: string; blockNo: string; blockName?: string
  quarter?: string; parcelNo: string; area?: number; landType: 'mulk' | 'miri'
  typeChange?: { date: string; to: 'mulk' | 'miri' }; owners: Owner[]; transfers: Transfer[]
  coords?: string; link?: string; notes?: string
}
export interface Settings { grandfatherBlocksSiblings: boolean; mushtaraka: boolean; raddToSpouse: boolean }
export interface Db { version: 1; persons: Person[]; estates: Estate[]; parcels: Parcel[]; settings: Settings }

export const DEFAULT_SETTINGS: Settings = { grandfatherBlocksSiblings: true, mushtaraka: false, raddToSpouse: true }
