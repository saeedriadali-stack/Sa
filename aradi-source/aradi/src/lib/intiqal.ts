import { F, Frac, ONE, ZERO, add, div, isZero, mul, sub } from './frac'
import type { Share, Solved } from './sharia'
import type { Rel } from './types'

/** `children` are the son/daughter entries recorded under this relative (for representation). */
export interface INode { key: string; rel: Rel; alive: boolean; children: INode[] }

const THIRD_DEGREE: Rel[] = ['grandfather', 'grandmotherPat', 'grandmotherMat', 'uncleFull', 'unclePat']
const survives = (n: INode): boolean => n.alive || n.children.some(survives)

/**
 * Ottoman Law of Succession to Immovable Property (1331 AH / 1913) for miri land:
 * males and females equal, heirs by degree, a dead heir replaced by his or her issue.
 * Written from general knowledge of the law, not checked against its text; the third degree is refused.
 */
export function solveIntiqal(nodes: INode[]): Solved {
  const out = new Map<string, Share>()
  const notes = ['قواعد قانون الانتقال هنا غير مراجَعة من مختص؛ قارنها بحجة حصر الإرث الانتقالي.']
  const give = (n: INode, amount: Frac, reason: string) => {
    const prev = out.get(n.key)
    out.set(n.key, prev && !isZero(prev.share) ? { key: n.key, share: add(prev.share, amount), reason: `${prev.reason} + ${reason}` } : { key: n.key, share: amount, reason })
  }
  /** Per stirpes: equal parts between surviving branches; a dead branch passes its part to its issue. */
  const stirpes = (list: INode[], amount: Frac, reason: string, depth = 0) => {
    const live = list.filter(survives)
    for (const n of live) {
      const part = div(amount, F(live.length))
      if (n.alive) give(n, part, depth ? `${reason} (بحق الخَلَفية عن أصله المتوفى)` : reason)
      else stirpes(n.children, part, reason, depth + 1)
    }
    return live.length > 0
  }
  const alive = (rels: Rel[]) => nodes.filter(n => n.alive && rels.includes(n.rel))
  const any = (rels: Rel[]) => nodes.filter(n => rels.includes(n.rel))

  const spouses = alive(['husband', 'wife'])
  const giveSpouses = (total: Frac, reason: string) => { for (const s of spouses) give(s, div(total, F(spouses.length)), reason) }
  const children = any(['son', 'daughter'])
  const father = alive(['father'])[0], mother = alive(['mother'])[0]

  if (children.some(survives)) {
    let rest = ONE
    if (spouses.length) { giveSpouses(F(1, 4), 'الربع مع الدرجة الأولى'); rest = sub(rest, F(1, 4)) }
    for (const p of [father, mother]) if (p) { give(p, F(1, 6), 'السدس مع وجود الفروع'); rest = sub(rest, F(1, 6)) }
    stirpes(children, rest, 'الباقي للفروع بالتساوي بين الذكر والأنثى')
  } else {
    const fatherSide = any(['brotherFull', 'sisterFull', 'brotherPat', 'sisterPat'])
    const motherSide = any(['brotherFull', 'sisterFull', 'brotherMat', 'sisterMat'])
    const fOk = !!father || fatherSide.some(survives), mOk = !!mother || motherSide.some(survives)
    if (fOk || mOk) {
      let rest = ONE
      if (spouses.length) { giveSpouses(F(1, 2), 'النصف مع الدرجة الثانية'); rest = sub(rest, F(1, 2)) }
      const fPart = fOk && mOk ? mul(rest, F(1, 2)) : fOk ? rest : ZERO
      const mPart = sub(rest, fPart)
      if (fOk) father ? give(father, fPart, mOk ? 'نصف الباقي (جهة الأب)' : 'الباقي كله لعدم وارث من جهة الأم') : stirpes(fatherSide, fPart, 'حصة الأب المتوفى لفروعه بالتساوي')
      if (mOk) mother ? give(mother, mPart, fOk ? 'نصف الباقي (جهة الأم)' : 'الباقي كله لعدم وارث من جهة الأب') : stirpes(motherSide, mPart, 'حصة الأم المتوفاة لفروعها بالتساوي')
    } else if (any(THIRD_DEGREE).some(survives)) {
      return { ok: false, message: 'ورثة الدرجة الثالثة في قانون الانتقال (الأجداد والأعمام وفروعهم) لا تُحسب آلياً. أدخِل الأنصبة من حجة حصر الإرث الانتقالي.' }
    } else if (spouses.length) giveSpouses(ONE, 'الكل لعدم وجود ورثة من الدرجات')
    else return { ok: false, message: 'لا يوجد ورثة أحياء في هذه التركة.' }
  }

  const flat: INode[] = []
  const walk = (list: INode[]) => { for (const n of list) { flat.push(n); walk(n.children) } }
  walk(nodes)
  const shares = flat.filter(n => n.alive).map(n => out.get(n.key) ?? { key: n.key, share: ZERO, reason: 'لا ينتقل إليه شيء: محجوب بدرجة أقرب أو بأصله الحي' })
  return { ok: true, shares, notes }
}
