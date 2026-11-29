import { F, Frac, ONE, ZERO, add, cmp, div, isZero, mul, sub, sum } from './frac'
import type { Gender, Rel, Settings } from './types'

/** 'sonLine' = a male-line descendant below a son (ابن ابن / بنت ابن وإن نزلوا). */
export type Cls = Rel | 'sonLine'
/** depth 1 = the relation itself; 2+ = its male-line issue (ابن الأخ، ابن العم، ابن ابن الابن…). */
export interface Claimant { key: string; cls: Cls; gender: Gender; depth: number }
export interface Share { key: string; share: Frac; reason: string }
export type Solved = { ok: true; shares: Share[]; notes: string[] } | { ok: false; message: string }

interface Group { members: Claimant[]; label: string }

const THIRD = F(1, 3), SIXTH = F(1, 6), HALF = F(1, 2), QUARTER = F(1, 4), EIGHTH = F(1, 8), TWO_THIRDS = F(2, 3)

/** Hanafi fara'id as applied by the Jordanian Personal Status Law of 1976. */
export function solveSharia(claimants: Claimant[], s: Settings): Solved {
  if (claimants.length === 0) return { ok: false, message: 'لا يوجد ورثة أحياء في هذه التركة.' }
  const out = new Map<string, Share>()
  const notes: string[] = []
  const give = (list: Claimant[], total: Frac, reason: string) => {
    const each = div(total, F(list.length))
    for (const c of list) out.set(c.key, { key: c.key, share: each, reason })
  }
  const block = (list: Claimant[], reason: string) => { for (const c of list) out.set(c.key, { key: c.key, share: ZERO, reason }) }
  const of = (cls: Cls, depth?: number) => claimants.filter(c => c.cls === cls && (depth === undefined || c.depth === depth))

  // ---------- descendants ----------
  const desc = claimants.filter(c => (c.depth === 1 && (c.cls === 'son' || c.cls === 'daughter')) || c.cls === 'sonLine')
  const maleLevel = Math.min(...desc.filter(c => c.gender === 'm').map(c => c.depth), Infinity)
  const liveDesc = desc.filter(c => c.depth <= maleLevel)
  block(desc.filter(c => c.depth > maleLevel), 'محجوب بالفرع الوارث الذكر الأقرب')
  const hasDesc = liveDesc.length > 0
  const hasMaleDesc = maleLevel !== Infinity
  const descAsaba: Claimant[] = liveDesc.filter(c => c.depth === maleLevel)
  let femaleFard = false
  {
    let remaining = TWO_THIRDS
    const levels = [...new Set(liveDesc.filter(c => c.depth < maleLevel).map(c => c.depth))].sort((a, b) => a - b)
    for (const lv of levels) {
      const girls = liveDesc.filter(c => c.depth === lv)
      const who = lv === 1 ? 'البنت' : 'بنت الابن'
      if (cmp(remaining, TWO_THIRDS) === 0) {
        const share = girls.length === 1 ? HALF : TWO_THIRDS
        give(girls, share, girls.length === 1 ? `النصف فرضاً (${who} المنفردة)` : 'الثلثان فرضاً بالتساوي')
        remaining = sub(remaining, share); femaleFard = true
      } else if (!isZero(remaining)) {
        give(girls, remaining, 'السدس فرضاً تكملةً للثلثين'); remaining = ZERO
      } else if (hasMaleDesc) descAsaba.push(...girls)
      else block(girls, 'لا شيء لها: استُكمل الثلثان بمن هنّ أقرب')
    }
  }

  // ---------- ascendants and spouses ----------
  const father = of('father'), mother = of('mother')
  const gfAll = of('grandfather')
  const grandfather = father.length ? [] : gfAll
  if (father.length) block(gfAll, 'محجوب بالأب')
  const husband = of('husband'), wives = of('wife')
  const sibs = claimants.filter(c => c.depth === 1 && ['brotherFull', 'sisterFull', 'brotherPat', 'sisterPat', 'brotherMat', 'sisterMat'].includes(c.cls))

  if (husband.length) give(husband, hasDesc ? QUARTER : HALF, hasDesc ? 'الربع فرضاً لوجود الفرع الوارث' : 'النصف فرضاً لعدم الفرع الوارث')
  if (wives.length) give(wives, hasDesc ? EIGHTH : QUARTER, (hasDesc ? 'الثمن فرضاً لوجود الفرع الوارث' : 'الربع فرضاً لعدم الفرع الوارث') + (wives.length > 1 ? ' (يُقسم بين الزوجات)' : ''))
  const spouseShare = sum([...husband, ...wives].map(c => out.get(c.key)!.share))

  if (mother.length) {
    if (hasDesc) give(mother, SIXTH, 'السدس فرضاً لوجود الفرع الوارث')
    else if (sibs.length >= 2) give(mother, SIXTH, 'السدس فرضاً لوجود جمع من الإخوة')
    else if (father.length && (husband.length || wives.length)) give(mother, mul(THIRD, sub(ONE, spouseShare)), 'ثلث الباقي بعد فرض أحد الزوجين (العُمَرية)')
    else give(mother, THIRD, 'الثلث فرضاً')
  }
  const gmMat = of('grandmotherMat'), gmPat = of('grandmotherPat')
  if (mother.length) block([...gmMat, ...gmPat], 'محجوبة بالأم')
  else {
    const gms = [...gmMat, ...(father.length ? [] : gmPat)]
    if (father.length) block(gmPat, 'محجوبة بالأب')
    if (gms.length) give(gms, SIXTH, gms.length > 1 ? 'السدس فرضاً يُقسم بين الجدات' : 'السدس فرضاً')
  }
  const elder = father.length ? father : grandfather
  const elderName = father.length ? 'الأب' : 'الجد'
  if (elder.length && hasDesc) give(elder, SIXTH, 'السدس فرضاً لوجود الفرع الوارث')

  // ---------- siblings ----------
  const bf = of('brotherFull', 1), sf = of('sisterFull', 1), bp = of('brotherPat', 1), sp = of('sisterPat', 1)
  const mat = [...of('brotherMat', 1), ...of('sisterMat', 1)]
  if (grandfather.length && !s.grandfatherBlocksSiblings && bf.length + sf.length + bp.length + sp.length > 0)
    return { ok: false, message: 'الجد مع الإخوة بطريقة المقاسمة غير محسوب آلياً. أدخِل الأنصبة يدوياً من الحجة، أو فعّل «الجد يحجب الإخوة» في الإعدادات.' }
  const topBlock = hasMaleDesc ? 'بالفرع الوارث الذكر' : father.length ? 'بالأب' : grandfather.length ? 'بالجد' : ''
  const maaGhayr = femaleFard && !hasMaleDesc
  let fullGroup: Group | null = null, patGroup: Group | null = null
  if (topBlock) block([...bf, ...sf, ...bp, ...sp], `محجوب ${topBlock}`)
  else {
    if (bf.length) fullGroup = { members: [...bf, ...sf], label: 'الأخ الشقيق' }
    else if (sf.length) {
      if (maaGhayr) fullGroup = { members: sf, label: 'الأخت الشقيقة (عصبة مع البنات)' }
      else give(sf, sf.length === 1 ? HALF : TWO_THIRDS, sf.length === 1 ? 'النصف فرضاً' : 'الثلثان فرضاً بالتساوي')
    }
    if (fullGroup) block([...bp, ...sp], `محجوب ب${fullGroup.label}`)
    else if (bp.length) patGroup = { members: [...bp, ...sp], label: 'الأخ لأب' }
    else if (sp.length) {
      if (maaGhayr) patGroup = { members: sp, label: 'الأخت لأب (عصبة مع البنات)' }
      else if (sf.length >= 2) block(sp, 'محجوبة بالأختين الشقيقتين لاستكمال الثلثين')
      else if (sf.length === 1) give(sp, SIXTH, 'السدس فرضاً تكملةً للثلثين مع الأخت الشقيقة')
      else give(sp, sp.length === 1 ? HALF : TWO_THIRDS, sp.length === 1 ? 'النصف فرضاً' : 'الثلثان فرضاً بالتساوي')
    }
  }
  if (mat.length) {
    const why = hasDesc ? 'بالفرع الوارث' : father.length ? 'بالأب' : grandfather.length ? 'بالجد' : ''
    if (why) block(mat, `محجوب ${why}`)
    else give(mat, mat.length === 1 ? SIXTH : THIRD, mat.length === 1 ? 'السدس فرضاً' : 'الثلث فرضاً بالتساوي بين الإخوة لأم')
  }

  // ---------- residuaries, strongest first ----------
  const asaba: Group[] = []
  if (hasMaleDesc) asaba.push({ members: descAsaba, label: maleLevel === 1 ? 'الابن' : 'ابن الابن' })
  if (elder.length) asaba.push({ members: elder, label: elderName })
  if (fullGroup) asaba.push(fullGroup)
  if (patGroup) asaba.push(patGroup)
  const far = claimants.filter(c =>
    (['brotherFull', 'brotherPat'].includes(c.cls) && c.depth >= 2) || ['uncleFull', 'unclePat'].includes(c.cls))
  block(far.filter(c => c.gender === 'f'), 'من ذوي الأرحام، لا ترث مع العصبة أو أصحاب الفروض')
  const rank = (c: Claimant) => (c.cls.startsWith('brother') ? 0 : 1000) + c.depth * 10 + (c.cls.endsWith('Full') ? 0 : 1)
  const farMale = far.filter(c => c.gender === 'm').sort((a, b) => rank(a) - rank(b))
  const farLabel = (c: Claimant) => {
    const kind = c.cls.endsWith('Full') ? 'الشقيق' : 'لأب'
    if (c.cls.startsWith('brother')) return `ابن ${'ابن '.repeat(c.depth - 2)}الأخ ${kind}`
    return c.depth === 1 ? `العم ${kind}` : `ابن ${'ابن '.repeat(c.depth - 2)}العم ${kind}`
  }
  for (let i = 0; i < farMale.length;) {
    const r = rank(farMale[i]); const members = farMale.filter(c => rank(c) === r)
    asaba.push({ members, label: farLabel(farMale[i]) }); i += members.length
  }

  // ---------- totals: awl, residue, radd ----------
  const fardKeys = [...out.values()].filter(x => !isZero(x.share)).map(x => x.key)
  const fardSum = sum(fardKeys.map(k => out.get(k)!.share))
  const winner = asaba[0]
  for (const g of asaba.slice(1)) block(g.members, `محجوب ب${winner.label}`)
  const c = cmp(fardSum, ONE)
  if (c > 0) {
    for (const k of fardKeys) { const x = out.get(k)!; x.share = div(x.share, fardSum); x.reason += '، ثم عالت المسألة' }
    notes.push(`المسألة عائلة: مجموع الفروض ${fardSum.n}/${fardSum.d} فنقص كل نصيب بنسبته.`)
    if (winner) block(winner.members, 'عصبة لم يبقَ لها شيء بعد أصحاب الفروض')
  } else {
    const rest = sub(ONE, fardSum)
    if (winner) {
      if (isZero(rest)) block(winner.members, 'عصبة لم يبقَ لها شيء بعد أصحاب الفروض')
      else {
        const units = winner.members.reduce((n, m) => n + (m.gender === 'm' ? 2 : 1), 0)
        const mixed = winner.members.some(m => m.gender === 'f') && winner.members.some(m => m.gender === 'm')
        for (const m of winner.members) {
          const part = mul(rest, F(m.gender === 'm' ? 2 : 1, units))
          const prev = out.get(m.key)
          const reason = mixed ? 'الباقي تعصيباً، للذكر مثل حظ الأنثيين' : 'الباقي تعصيباً'
          out.set(m.key, prev && !isZero(prev.share)
            ? { key: m.key, share: add(prev.share, part), reason: `${prev.reason} + ${reason}` }
            : { key: m.key, share: part, reason })
        }
      }
    } else if (!isZero(rest)) {
      const spouses = new Set([...husband, ...wives].map(x => x.key))
      const others = fardKeys.filter(k => !spouses.has(k))
      if (others.length) {
        const base = sum(others.map(k => out.get(k)!.share))
        const pool = sub(ONE, spouseShare)
        for (const k of others) { const x = out.get(k)!; x.share = mul(pool, div(x.share, base)); x.reason += ' + الباقي ردّاً' }
        notes.push('لا عاصب، فرُدّ الباقي على أصحاب الفروض غير الزوجين بنسبة فروضهم.')
      } else if (spouses.size && s.raddToSpouse) {
        for (const k of spouses) { const x = out.get(k)!; x.share = div(x.share, spouseShare); x.reason += ' + الباقي ردّاً لعدم وارث آخر' }
        notes.push('لا وارث غير أحد الزوجين فرُدّ عليه الباقي (إعداد قابل للتغيير).')
      } else return { ok: false, message: 'بقي من التركة جزء بلا وارث من أصحاب الفروض أو العصبات (ذوو الأرحام أو الخزينة). أدخِل الأنصبة يدوياً.' }
    }
  }

  // The "shared" case: full siblings join the maternal siblings' third when nothing is left for them.
  if (s.mushtaraka && fullGroup && bf.length && winner === fullGroup && mat.length >= 2 &&
      fullGroup.members.every(m => isZero(out.get(m.key)!.share)) && !isZero(out.get(mat[0].key)!.share)) {
    const pool = sum(mat.map(m => out.get(m.key)!.share))
    give([...mat, ...fullGroup.members], pool, 'يشتركون في الثلث بالتساوي (المسألة المشتركة)')
    notes.push('المسألة المشتركة: أُشرك الأشقاء مع الإخوة لأم في الثلث.')
  }

  for (const cl of claimants) if (!out.has(cl.key)) block([cl], 'لا يرث في هذه المسألة')
  if (!out.size || [...out.values()].every(x => isZero(x.share))) return { ok: false, message: 'لا يوجد بين المذكورين وارث من أصحاب الفروض أو العصبات. أدخِل الأنصبة يدوياً.' }
  return { ok: true, shares: claimants.map(cl => out.get(cl.key)!), notes }
}
