import { useMemo, useState } from 'react'
import { LAND, REGISTRY } from '../labels'
import { computeParcel } from '../lib/parcel'
import { uid } from '../lib/store'
import { sampleDb } from '../sample'
import { go, useStore } from '../state'

export default function Parcels() {
  const { db, update, replace } = useStore()
  const [q, setQ] = useState('')
  const rows = useMemo(() => db.parcels.map(p => ({ p, r: computeParcel(db, p) })), [db])
  const shown = rows.filter(({ p }) => !q.trim() || [p.governorate, p.locality, p.blockNo, p.blockName, p.parcelNo, p.quarter, p.registry && REGISTRY[p.registry]].join(' ').includes(q.trim()))
  const add = () => {
    const id = uid()
    update(d => { d.parcels.push({ id, governorate: '', locality: '', blockNo: '', parcelNo: '', landType: 'mulk', owners: [], transfers: [] }) })
    go('parcel/' + id)
  }
  const empty = !db.parcels.length && !db.persons.length
  return <>
    <div className="pagehead">
      <h1>قطع الأراضي</h1>
      <button className="btn primary" onClick={add}>＋ قطعة جديدة</button>
    </div>
    {db.parcels.length > 3 && <input className="search" type="search" placeholder="ابحث بالبلدة أو رقم الحوض أو القطعة" value={q} onChange={e => setQ(e.target.value)} />}
    {empty && <div className="card empty">
      <p>ابدأ بإضافة قطعة أرض، ثم مالكها الأصلي، ثم ورثة كل متوفى. التطبيق يحسب حصة كل مالك حالي.</p>
      <button className="btn" onClick={() => replace(sampleDb())}>حمّل مثالاً تجريبياً</button>
    </div>}
    <div className="grid">
      {shown.map(({ p, r }) => <a key={p.id} className="card parcel" href={'#/parcel/' + p.id}>
        <div className="where">{p.locality || 'بلدة غير محددة'}<small>{p.governorate}</small></div>
        <div className="nums"><span>حوض <b>{p.blockNo || '—'}</b></span><span>قطعة <b>{p.parcelNo || '—'}</b></span></div>
        <div className="meta">
          {p.registry && <span className="tag">{REGISTRY[p.registry]}</span>}
          <span className={'tag ' + p.landType}>{LAND[p.landType]}</span>
          {p.area ? <span>{p.area.toLocaleString('en')} م²</span> : null}
          <span>{r.holdings.length} مالك</span>
          {r.warnings.length > 0 && <span className="tag warn">{r.warnings.length} تنبيه</span>}
        </div>
      </a>)}
    </div>
    {!shown.length && db.parcels.length > 0 && <p className="muted">لا توجد قطعة مطابقة.</p>}
  </>
}
