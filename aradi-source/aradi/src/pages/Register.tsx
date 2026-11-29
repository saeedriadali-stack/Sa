import { KIND, SOURCE, SOURCE_ORDER, STATUS, statusOf, today } from '../lib/archive'
import { printPage } from '../native'
import { useStore } from '../state'

/** The incoming register as a printable sheet, one table per court. */
export default function Register() {
  const { db } = useStore()
  const now = today()
  return <main className="report">
    <div className="noprint actions"><a className="btn" href="#/archive">→ رجوع</a><button className="btn primary" onClick={() => printPage('سجل-الوارد')}>طباعة / حفظ PDF</button></div>
    <h1>سجل الكتب الواردة</h1>
    <p className="ref">{db.settings.office.name} — حتى {now}</p>
    {!db.docs.length && <p className="muted">الأرشيف فارغ.</p>}
    {SOURCE_ORDER.filter(k => db.docs.some(d => d.source === k)).map(k => <section key={k}>
      <h2>{SOURCE[k]}</h2>
      <div className="scroll"><table className="shares register"><thead><tr><th>#</th><th>النوع</th><th>الرقم</th><th>ورد</th><th>الموضوع</th><th>الحوض/القطعة</th><th>موعد الرد</th><th>الحالة</th><th>رقم الصادر</th><th>الجلسة القادمة</th></tr></thead><tbody>
        {db.docs.filter(d => d.source === k).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt)).map((d, i) => <tr key={d.id}>
          <td>{i + 1}</td><td>{KIND[d.kind]}</td><td>{d.number ?? `أرشيف ${d.serial}`}</td><td>{d.receivedAt}</td><td className="reason">{[d.subject, d.parties].filter(Boolean).join(' — ')}</td>
          <td>{[d.blockNo, d.parcelNo].filter(Boolean).join('/') || '—'}</td><td>{d.needsReply ? d.replyDue ?? '—' : '—'}</td><td>{STATUS[statusOf(d, now)]}{d.repliedAt ? ` ${d.repliedAt}` : ''}</td><td>{d.outNumber ?? ''}</td><td>{d.nextHearing ?? ''}</td>
        </tr>)}
      </tbody></table></div>
    </section>)}
  </main>
}
