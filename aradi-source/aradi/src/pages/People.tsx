import { useMemo } from 'react'
import { computeParcel, isDead } from '../lib/parcel'
import { personUse, removePersons } from '../lib/people'
import { LEVEL, LEVEL_CLASS, seizedPersons } from '../lib/seizure'
import { uid } from '../lib/store'
import type { Person } from '../lib/types'
import { useStore } from '../state'
import { FracView } from '../ui'

export default function People() {
  const { db, update } = useStore()
  const holdings = useMemo(() => {
    const m = new Map<string, { href: string; label: string; share: import('../lib/frac').Frac }[]>()
    for (const p of db.parcels) for (const h of computeParcel(db, p).holdings)
      m.set(h.personId, [...(m.get(h.personId) ?? []), { href: '#/parcel/' + p.id, label: `${p.locality || 'قطعة'} ${p.blockNo}/${p.parcelNo}`, share: h.share }])
    return m
  }, [db])
  const seized = useMemo(() => seizedPersons(db), [db])
  const remove = (p: Person) => {
    const u = personUse(db, p.id); const takes = [u.estate ? 'تركته وورثتها' : '', u.heirOf ? `مكانه وارثاً في ${u.heirOf} تركة` : '', u.owns ? `ملكيته في ${u.owns} قطعة` : '', u.transfers ? `${u.transfers} انتقال ملكية` : ''].filter(Boolean)
    if (takes.length && !confirm(`حذف «${p.name || 'بلا اسم'}» يحذف معه: ${takes.join('، ')}.\nستتغير نتائج الحصص في ما يخصه. هل تتابع؟`)) return
    update(d => removePersons(d, [p.id]))
  }
  const removeAll = () => {
    if (!confirm(`حذف جميع الأشخاص (${db.persons.length}) مع كل التركات (${db.estates.length}) والملاك وانتقالات الملكية؟\nتبقى القطع ببياناتها والأرشيف والتقارير. لا يمكن التراجع؛ خذ نسخة احتياطية من الإعدادات أولاً إن احتجت.`)) return
    update(d => removePersons(d, d.persons.map(p => p.id)))
  }
  const set = (id: string, fn: (p: Person) => void) => update(d => fn(d.persons.find(p => p.id === id)!))
  return <>
    <div className="pagehead"><h1>الأشخاص</h1><button className="btn primary" onClick={() => update(d => { d.persons.push({ id: uid(), name: '', gender: 'm' }) })}>＋ شخص</button></div>
    {!db.persons.length && <p className="muted">لا أشخاص بعد. يُضافون تلقائياً عند إدخال الملاك والورثة.</p>}
    <div className="people">{db.persons.map(p => <div key={p.id} className="card person">
      <div className="form">
        <label className="field"><span>الاسم</span><input value={p.name} onChange={e => set(p.id, x => { x.name = e.target.value })} /></label>
        <label className="field narrow"><span>الجنس</span><select value={p.gender} onChange={e => set(p.id, x => { x.gender = e.target.value as 'm' | 'f' })}><option value="m">ذكر</option><option value="f">أنثى</option></select></label>
        <label className="field narrow"><span>تاريخ الوفاة</span><input type="date" value={p.deathDate ?? ''} onChange={e => set(p.id, x => { x.deathDate = e.target.value || undefined; if (e.target.value) x.deceased = true })} /></label>
        <label className="field check narrow"><input type="checkbox" checked={isDead(db, p)} disabled={!!p.deathDate || db.estates.some(e => e.personId === p.id)} onChange={e => set(p.id, x => { x.deceased = e.target.checked })} /><span>متوفى</span></label>
      </div>
      <div className="inline wrap">
        {seized.has(p.id) && <a className={'pill ' + LEVEL_CLASS[seized.get(p.id)!.level]} href="#/seizures" title={`الحجز باسم: ${seized.get(p.id)!.seizure.name}`}>⛔ حجز — {LEVEL[seized.get(p.id)!.level]}</a>}
        {(holdings.get(p.id) ?? []).map((h, i) => <a key={i} className="chip" href={h.href}>{h.label} <FracView f={h.share} /></a>)}
        {isDead(db, p) && <a className="btn small" href={'#/estate/' + p.id}>{db.estates.some(e => e.personId === p.id) ? 'تركته' : 'احصر تركته'}</a>}
        <button className="btn small danger" aria-label={`حذف ${p.name || 'شخص بلا اسم'}`} onClick={() => remove(p)}>🗑 حذف</button>
      </div>
    </div>)}</div>
    {db.persons.length > 0 && <div className="card dangerzone">
      <p className="muted">انتهيت من حصر الإرث؟ يمكنك مسح جميع الأشخاص والتركات دفعة واحدة. القطع والأرشيف والتقارير تبقى.</p>
      <button className="btn danger" onClick={removeAll}>🗑 حذف جميع الأشخاص ({db.persons.length})</button>
    </div>}
  </>
}
