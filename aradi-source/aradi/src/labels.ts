import type { Db, Estate, HeirEntry, Regime, Rel } from './lib/types'

export const REL: Record<Rel, string> = {
  husband: 'زوج', wife: 'زوجة', son: 'ابن', daughter: 'بنت', father: 'أب', mother: 'أم',
  grandfather: 'جد (أبو الأب)', grandmotherPat: 'جدة (أم الأب)', grandmotherMat: 'جدة (أم الأم)',
  brotherFull: 'أخ شقيق', sisterFull: 'أخت شقيقة', brotherPat: 'أخ لأب', sisterPat: 'أخت لأب',
  brotherMat: 'أخ لأم', sisterMat: 'أخت لأم', uncleFull: 'عم شقيق', unclePat: 'عم لأب',
}
export const REL_ORDER = Object.keys(REL) as Rel[]
export const REGIME: Record<Regime, string> = { sharia: 'فريضة شرعية', intiqal: 'قانون الانتقال' }
export const LAND = { mulk: 'ملك', miri: 'أميرية' } as const
export const REGISTRY = { maliya: 'مالية', jordanian: 'تسوية أردنية', palestinian: 'تسوية فلسطينية' } as const

export const personName = (db: Db, id: string) => db.persons.find(p => p.id === id)?.name || 'بلا اسم'

/** "ابن — من فروع أحمد" for an heir recorded under another heir. */
export function relLabel(db: Db, e: Estate, h: HeirEntry) {
  if (!h.via) return REL[h.rel]
  const up = e.heirs.find(x => x.id === h.via)
  return `${REL[h.rel]} ${up ? personName(db, up.personId) : '؟'}`
}
