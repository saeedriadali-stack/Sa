import { LAND, REGIME, REGISTRY, personName, relLabel } from '../labels'
import { estateShares } from '../lib/estate'
import { lcmDen } from '../lib/frac'
import { parcelRef } from '../lib/geo'
import { computeParcel } from '../lib/parcel'
import { printPage } from '../native'
import { useStore } from '../state'
import { FracView, Warnings, sharesOf } from '../ui'
import { SharesTable } from './ParcelPage'

export default function Report({ id }: { id: string }) {
  const { db } = useStore()
  const p = db.parcels.find(x => x.id === id)
  if (!p) return <main><p className="muted">القطعة غير موجودة. <a href="#/parcels">العودة</a></p></main>
  const r = computeParcel(db, p)
  const deaths = r.steps.filter(s => s.kind === 'death')
  return <main className="report">
    <div className="noprint actions"><a className="btn" href={'#/parcel/' + p.id}>→ رجوع</a><button className="btn primary" onClick={() => printPage(`حصص-${p.blockNo}-${p.parcelNo}`)}>طباعة / حفظ PDF</button></div>
    <h1>بيان حصص الإرث في قطعة أرض</h1>
    <p className="ref">{parcelRef(p)}</p>
    <div className="scroll"><table className="kv"><tbody>
      <tr><th>نوع الأرض</th><td>{LAND[p.landType]}{p.typeChange?.date ? ` — صارت ${LAND[p.typeChange.to]} في ${p.typeChange.date}` : ''}</td><th>المساحة</th><td>{p.area ? `${p.area.toLocaleString('en')} م²` : '—'}</td></tr>
      {p.registry && <tr><th>نوع التسجيل</th><td colSpan={3}>{REGISTRY[p.registry]}</td></tr>}
      <tr><th>الملاك الأصليون</th><td colSpan={3}>{p.owners.map(o => `${personName(db, o.personId)} (${o.share})`).join('، ') || '—'}</td></tr>
      {p.coords && <tr><th>الإحداثيات</th><td colSpan={3} dir="ltr">{p.coords}</td></tr>}
    </tbody></table></div>

    <h2>الحصص الحالية</h2>
    <SharesTable db={db} p={p} r={r} />
    <Warnings list={r.warnings} />

    {deaths.length > 0 && <h2>تفصيل التركات بترتيبها</h2>}
    {deaths.map((s, i) => {
      const e = db.estates.find(x => x.personId === s.personId)!
      const res = estateShares(db, e, s.regime!)
      const cert = e.cert?.[s.regime!]
      if (!res.ok) return null
      const base = lcmDen(res.rows.map(x => x.share))
      return <section key={i} className="case">
        <h3>{i + 1}. {personName(db, s.personId)} <small>{s.date ? `توفي ${s.date}` : 'تاريخ الوفاة غير مُدخل'} — {REGIME[s.regime!]} — {s.source === 'certificate' ? `حسب الحجة${cert?.number ? ` رقم ${cert.number}` : ''}${cert?.court ? `، ${cert.court}` : ''}` : 'حساب التطبيق'}</small></h3>
        <p>حصته في القطعة عند الوفاة: <FracView f={s.amount} /></p>
        <div className="scroll"><table className="shares"><thead><tr><th>الوارث</th><th>الصلة</th><th>نصيبه من التركة</th><th>من {String(base)}</th><th>ما آل إليه من القطعة</th><th>السبب</th></tr></thead><tbody>
          {res.rows.filter(x => x.share.n !== 0n).map((x, j) => { const h = e.heirs.find(k => k.id === x.entryId) ?? e.heirs.find(k => k.personId === x.personId); return <tr key={j}>
            <td>{personName(db, x.personId)}</td><td>{h ? relLabel(db, e, h) : ''}</td><td><FracView f={x.share} /></td><td>{sharesOf(x.share, base)}</td>
            <td>{(() => { const t = s.to.find(k => k.personId === x.personId); return t ? <FracView f={t.share} /> : '' })()}</td><td className="reason">{x.reason}</td>
          </tr> })}
        </tbody></table></div>
      </section>
    })}
    <p className="disclaimer">أُعدّ هذا البيان بتطبيق «أراضي» بتاريخ {new Date().toLocaleDateString('en-CA')}. هو حساب مساعد لا يُعدّ وثيقة رسمية ولا يغني عن حجة حصر الإرث الصادرة عن المحكمة المختصة ولا عن سجلات دائرة الأراضي.</p>
  </main>
}
