import { useMemo, useState } from 'react'
import { LEVEL, LEVEL_CLASS, seizedPersons } from '../lib/seizure'
import { blankDoc } from '../ingest'
import { LAND, REGIME, REGISTRY, personName } from '../labels'
import { KIND_ICON, STATUS, docTitle, dueText, sourceLabel, statusOf, today } from '../lib/archive'
import { F, ZERO, div, eq, isZero, mul, ONE, toNumber, type Frac } from '../lib/frac'
import { geopst, geopstSteps, googleMaps, parcelRef, parseSpot } from '../lib/geo'
import { computeParcel, isDead, type ParcelResult } from '../lib/parcel'
import { toCsv, uid } from '../lib/store'
import type { Db, Parcel, Registry } from '../lib/types'
import { go, useStore } from '../state'
import { Field, FracView, PersonPicker, Section, Warnings, download, percent, sharesOf } from '../ui'

export default function ParcelPage({ id }: { id: string }) {
  const { db, update } = useStore()
  const p = db.parcels.find(x => x.id === id)
  const r = useMemo(() => (p ? computeParcel(db, p) : null), [db, p])
  const [copied, setCopied] = useState('')
  if (!p || !r) return <p className="muted">القطعة غير موجودة. <a href="#/parcels">العودة إلى القطع</a></p>
  const set = (fn: (x: Parcel) => void) => update(d => fn(d.parcels.find(x => x.id === id)!))
  const text = (k: 'governorate' | 'locality' | 'blockNo' | 'blockName' | 'quarter' | 'parcelNo' | 'coords' | 'link' | 'notes') =>
    ({ value: p[k] ?? '', onChange: (e: { target: { value: string } }) => set(x => { x[k] = e.target.value }) })
  const ref = parcelRef(p)
  const copyText = (value: string, key: string) => { navigator.clipboard?.writeText(value).then(() => { setCopied(key); setTimeout(() => setCopied(''), 1500) }, () => {}) }
  const search = geopstSteps(p), spot = parseSpot(p.link) ?? parseSpot(p.coords)
  const now = today()
  const papers = db.docs.filter(d => d.parcelId === p.id || (!d.parcelId && !!p.blockNo && d.blockNo === p.blockNo && d.parcelNo === p.parcelNo))
  const addPaper = () => { const doc = blankDoc(db, { kind: 'objection', parcelId: p.id, locality: p.locality || undefined, blockNo: p.blockNo || undefined, parcelNo: p.parcelNo || undefined }); update(d => { d.docs.push(doc) }); go('doc/' + doc.id) }
  const remove = () => { if (confirm('حذف هذه القطعة نهائياً؟ الأشخاص والتركات تبقى.')) { update(d => { d.parcels = d.parcels.filter(x => x.id !== id) }); go('parcels') } }

  return <>
    <div className="pagehead">
      <div><a className="back" href="#/parcels">→ القطع</a><h1>{p.locality || 'قطعة جديدة'} <small>حوض {p.blockNo || '—'} / قطعة {p.parcelNo || '—'}</small></h1></div>
      <div className="actions">
        <a className="btn" href={'#/report/' + p.id}>تقرير للطباعة</a>
        <button className="btn" onClick={() => download(`shares-${p.blockNo}-${p.parcelNo}.csv`, toCsv(db, p, r), 'text/csv;charset=utf-8')}>تصدير CSV</button>
      </div>
    </div>

    <Section title="الحصص الحالية"><SharesTable db={db} p={p} r={r} /><Warnings list={r.warnings} /></Section>

    <Section title="كتب المحكمة على هذه القطعة" actions={<button className="btn small" onClick={addPaper}>＋ كتاب لهذه القطعة</button>}>
      {!papers.length && <p className="muted">لا اعتراضات أو كتب مؤرشفة على هذه القطعة.</p>}
      <ul className="rows">{papers.map(d => { const st = statusOf(d, now); return <li key={d.id}><a href={'#/doc/' + d.id}>
        <span className="ricon" aria-hidden>{KIND_ICON[d.kind]}</span>
        <span className="rmain"><b>{docTitle(d)}</b><small>{sourceLabel(d)}{d.subject ? ` — ${d.subject}` : ''}{d.nextHearing && d.nextHearing >= now ? ` — جلسة ${d.nextHearing}` : ''}</small></span>
        <span className={'pill ' + st}>{st === 'replied' || st === 'none' ? STATUS[st] : dueText(d, now)}</span>
      </a></li> })}</ul>
    </Section>

    <Section title="بيانات القطعة">
      <div className="form">
        <Field label="نوع التسجيل" hint="الأرقام نفسها تدل على أرض مختلفة في كل نوع">
          <select value={p.registry ?? ''} onChange={e => set(x => { x.registry = (e.target.value || undefined) as Registry | undefined })}>
            <option value="">— غير محدد —</option>{(Object.keys(REGISTRY) as Registry[]).map(k => <option key={k} value={k}>{REGISTRY[k]}</option>)}
          </select>
        </Field>
        <Field label="المحافظة"><input {...text('governorate')} /></Field>
        <Field label="البلدة / القرية"><input {...text('locality')} /></Field>
        <Field label="رقم الحوض"><input inputMode="numeric" {...text('blockNo')} /></Field>
        <Field label="اسم الحوض"><input {...text('blockName')} /></Field>
        <Field label="الحي"><input {...text('quarter')} /></Field>
        <Field label="رقم القطعة"><input inputMode="numeric" {...text('parcelNo')} /></Field>
        <Field label="المساحة (م²)"><input type="number" min="0" step="any" value={p.area ?? ''} onChange={e => set(x => { x.area = e.target.value ? Number(e.target.value) : undefined })} /></Field>
        <Field label="نوع الأرض" hint={p.landType === 'mulk' ? 'تُقسم بالفريضة الشرعية' : 'تُقسم بقانون الانتقال: الذكر كالأنثى'}>
          <select value={p.landType} onChange={e => set(x => { x.landType = e.target.value as Parcel['landType'] })}><option value="mulk">ملك</option><option value="miri">أميرية</option></select>
        </Field>
        <label className="field wide check">
          <input type="checkbox" checked={!!p.typeChange} onChange={e => set(x => { x.typeChange = e.target.checked ? { date: '', to: x.landType === 'miri' ? 'mulk' : 'miri' } : undefined })} />
          <span>تغيّر نوع الأرض في تاريخ معيّن (مثلاً أميرية صارت ملكاً بدخولها حدود البلدية)</span>
        </label>
        {p.typeChange && <>
          <Field label="تاريخ التحوّل"><input type="date" value={p.typeChange.date} onChange={e => set(x => { x.typeChange!.date = e.target.value })} /></Field>
          <Field label="صارت" hint="الوفيات من هذا التاريخ تُحسب بالنوع الجديد">
            <select value={p.typeChange.to} onChange={e => set(x => { x.typeChange!.to = e.target.value as Parcel['landType'] })}><option value="mulk">ملك</option><option value="miri">أميرية</option></select>
          </Field>
        </>}
        <Field label="ملاحظات" wide><textarea rows={2} {...text('notes')} /></Field>
      </div>
    </Section>

    <Section title="موقع القطعة على الخريطة" note="التطبيق لا يبحث داخل GeoPST: خريطتهم خلف تسجيل دخول. هذه خانات «البحث العقاري» عندهم بترتيبها؛ انسخ كل قيمة إلى خانتها هناك.">
      <div className="chips" role="group" aria-label="نوع التسجيل">{(Object.keys(REGISTRY) as Registry[]).map(k => <button key={k} className={p.registry === k ? 'on' : ''} aria-pressed={p.registry === k} onClick={() => set(x => { x.registry = k })}>{REGISTRY[k]}</button>)}</div>
      <p>التبويب في GeoPST: <b>«{search.tab}»</b></p>
      {search.note && <p className="todo">{search.note}</p>}
      <ol className="steps">{search.steps.map(st => <li key={st.label} className={st.missing ? 'missing' : ''}>
        <span className="slabel">{st.label}</span>
        <code>{st.value || '—'}</code>
        <button className="btn small" disabled={!st.value} onClick={() => copyText(st.value, st.label)}>{copied === st.label ? 'نُسخ ✓' : 'نسخ'}</button>
        {st.missing && <small className="hint">غير مُدخل في بيانات القطعة أعلاه</small>}
        {st.hint && <small>{st.hint}</small>}
      </li>)}</ol>
      <div className="locator">
        <a className="btn primary" href={geopst.url(p)} target="_blank" rel="noreferrer">{spot?.kind === 'grid' ? 'افتح القطعة مباشرة في' : 'افتح'} {geopst.name} ↗</a>
        {googleMaps(p) && <a className="btn" href={googleMaps(p)} target="_blank" rel="noreferrer">خرائط Google ↗</a>}
        <button className="btn small" onClick={() => copyText(ref, 'all')} disabled={!ref}>{copied === 'all' ? 'نُسخ ✓' : 'نسخ البيانات كلها'}</button>
      </div>
      <h3>بعد أن تجد القطعة: احفظ موضعها</h3>
      <p className="muted">الصق رابط الخريطة من شريط العنوان في GeoPST وهي واقفة على القطعة، أو إحداثياتها. في المرة القادمة يفتح الزر الخريطة على القطعة نفسها دون بحث.</p>
      <div className="form">
        <Field label="رابط GeoPST أو رابط محفوظ" hint={spot?.kind === 'grid' && parseSpot(p.link) ? 'قُرئ الموضع من الرابط ✓' : undefined}><input dir="ltr" type="url" placeholder="https://geopst.com/map?x=…&y=…" {...text('link')} /></Field>
        <Field label="الإحداثيات" hint={p.coords && !parseSpot(p.coords) ? 'لم أفهم الصيغة. اكتب رقمين: شرق، شمال (شبكة فلسطين) أو خط العرض، خط الطول.' : parseSpot(p.coords)?.kind === 'latlon' ? 'خط عرض وطول: تُفتح في خرائط Google' : parseSpot(p.coords)?.kind === 'grid' ? 'شبكة فلسطين: تُفتح في GeoPST ✓' : undefined}><input dir="ltr" placeholder="150250, 178400" {...text('coords')} /></Field>
      </div>
      {p.link && /^https?:\/\//.test(p.link) && !parseSpot(p.link) && <a href={p.link} target="_blank" rel="noreferrer">فتح الرابط المحفوظ ↗</a>}
    </Section>

    <Section title="الملاك الأصليون" note="كما في سند التسجيل. مجموع الحصص يجب أن يساوي واحداً صحيحاً (مثال: 1/2 و 1/2).">
      <div className="scroll"><table className="edit"><thead><tr><th>المالك</th><th>الحصة</th><th></th></tr></thead><tbody>
        {p.owners.map((o, i) => <tr key={i}>
          <td><PersonPicker value={o.personId} onChange={v => set(x => { x.owners[i].personId = v })} /></td>
          <td><input className="num" dir="ltr" value={o.share} placeholder="1/2" onChange={e => set(x => { x.owners[i].share = e.target.value })} /></td>
          <td className="rowact">
            {o.personId && <a className="btn small" href={'#/estate/' + o.personId}>تركته</a>}
            <button className="btn small danger" onClick={() => set(x => { x.owners.splice(i, 1) })} aria-label="حذف المالك">✕</button>
          </td>
        </tr>)}
      </tbody></table></div>
      <button className="btn" onClick={() => set(x => { x.owners.push({ personId: '', share: x.owners.length ? '' : '1' }) })}>＋ مالك أصلي</button>
    </Section>

    <Section title="التسلسل الملكي" note="الوفيات والتصرفات بترتيبها الزمني، وما انتقل في كل منها من هذه القطعة.">
      {!r.steps.length && <p className="muted">لا وفيات محصورة بعد. افتح «تركته» بجانب المالك لإدخال ورثته.</p>}
      <ol className="timeline">{r.steps.map((s, i) => <li key={i}>
        <div className="when">{s.date || 'بلا تاريخ'}</div>
        <div>
          {s.kind === 'death'
            ? <><b>وفاة <a href={'#/estate/' + s.personId}>{personName(db, s.personId)}</a></b> <span className={'tag ' + (s.regime === 'sharia' ? 'mulk' : 'miri')}>{REGIME[s.regime!]}</span> <span className="tag">{s.source === 'certificate' ? 'حسب الحجة' : 'حساب التطبيق'}</span></>
            : <b>{s.label} من {personName(db, s.personId)}</b>}
          <div className="moved">انتقل <FracView f={s.amount} /> إلى: {s.to.map((t, j) => <span key={j} className="chip">{personName(db, t.personId)} <FracView f={t.share} /></span>)}</div>
        </div>
      </li>)}</ol>
      {r.holdings.filter(h => h.unsettled).map(h => <p key={h.personId} className="todo">«{personName(db, h.personId)}» متوفى وله <FracView f={h.share} /> — <a href={'#/estate/' + h.personId}>احصر تركته</a></p>)}
      <Tree db={db} p={p} r={r} />
    </Section>

    <Section title="تصرفات غير الإرث" note="بيع أو هبة لجزء من القطعة. الكسر من كامل القطعة لا من حصة البائع.">
      <div className="scroll"><table className="edit"><thead><tr><th>التاريخ</th><th>النوع</th><th>من</th><th>إلى</th><th>الكسر</th><th></th></tr></thead><tbody>
        {p.transfers.map((t, i) => <tr key={t.id}>
          <td><input type="date" value={t.date} onChange={e => set(x => { x.transfers[i].date = e.target.value })} /></td>
          <td><select value={t.kind} onChange={e => set(x => { x.transfers[i].kind = e.target.value as 'sale' | 'gift' })}><option value="sale">بيع</option><option value="gift">هبة</option></select></td>
          <td><PersonPicker value={t.fromId} onChange={v => set(x => { x.transfers[i].fromId = v })} /></td>
          <td><PersonPicker value={t.toId} onChange={v => set(x => { x.transfers[i].toId = v })} /></td>
          <td><input className="num" dir="ltr" value={t.fraction} placeholder="1/8" onChange={e => set(x => { x.transfers[i].fraction = e.target.value })} /></td>
          <td className="rowact"><button className="btn small danger" onClick={() => set(x => { x.transfers.splice(i, 1) })} aria-label="حذف التصرف">✕</button></td>
        </tr>)}
      </tbody></table></div>
      <button className="btn" onClick={() => set(x => { x.transfers.push({ id: uid(), date: '', kind: 'sale', fromId: '', toId: '', fraction: '' }) })}>＋ تصرّف</button>
    </Section>

    <p><button className="btn danger" onClick={remove}>حذف القطعة</button></p>
  </>
}

export function SharesTable({ db, p, r }: { db: Db; p: Parcel; r: ParcelResult }) {
  if (!r.holdings.length) return <p className="muted">أضف المالك الأصلي وحصته لتظهر الحصص.</p>
  const area = (f: Frac) => (p.area ? (toNumber(f) * p.area).toLocaleString('en', { maximumFractionDigits: 2 }) : '—')
  const seized = seizedPersons(db)
  return <div className="scroll"><table className="shares">
    <thead><tr><th>المالك</th><th>الحصة</th><th>من أصل {String(r.base)}</th><th>النسبة</th><th>المساحة م²</th></tr></thead>
    <tbody>{r.holdings.map(h => {
      const person = db.persons.find(x => x.id === h.personId); const held = seized.get(h.personId)
      return <tr key={h.personId} className={h.unsettled ? 'unsettled' : ''}>
        <td>{h.unsettled && <span className="tag warn">تركة غير محصورة</span>} {held && <a className={'pill ' + LEVEL_CLASS[held.level]} href="#/seizures" title={`الحجز باسم: ${held.seizure.name}${held.seizure.number ? ` — كتاب ${held.seizure.number}` : ''}`}>⛔ حجز — {LEVEL[held.level]}</a>} {person && isDead(db, person) ? <a href={'#/estate/' + h.personId}>{person.name}</a> : personName(db, h.personId)}</td>
        <td><FracView f={h.share} /></td><td>{sharesOf(h.share, r.base)}</td><td>{percent(h.share)}</td><td>{area(h.share)}</td>
      </tr>
    })}</tbody>
    <tfoot><tr className={eq(r.total, ONE) ? '' : 'bad'}><td>المجموع</td><td><FracView f={r.total} /></td><td>{sharesOf(r.total, r.base)}</td><td>{percent(r.total)}</td><td>{area(r.total)}</td></tr></tfoot>
  </table></div>
}

/** Who received what from whom, as a nested list; each branch shows the part of the parcel that came down that line. */
function Tree({ db, p, r }: { db: Db; p: Parcel; r: ParcelResult }) {
  const [open, setOpen] = useState(false)
  if (!r.steps.some(s => s.kind === 'death')) return null
  const node = (personId: string, inflow: Frac, path: string[]): React.ReactNode => {
    const step = path.includes(personId) ? undefined : r.steps.find(s => s.kind === 'death' && s.personId === personId)
    return <li key={path.join('>') + personId}>
      <span className={'who' + (step ? ' dead' : '')}>{personName(db, personId)} <FracView f={inflow} /></span>
      {step && !isZero(step.amount) && <ul>{step.to.map(t => node(t.personId, mul(inflow, div(t.share, step.amount)), [...path, personId]))}</ul>}
    </li>
  }
  return <div className="treewrap">
    <button className="btn small" onClick={() => setOpen(!open)}>{open ? 'إخفاء شجرة التسلسل' : 'عرض شجرة التسلسل'}</button>
    {open && <div className="scroll"><ul className="tree">{p.owners.filter(o => o.personId).map(o => {
      let f: Frac = ZERO; try { const [n, d] = o.share.split('/'); f = F(BigInt(n), BigInt(d ?? 1)) } catch { /* invalid share already warned */ }
      return node(o.personId, f, [])
    })}</ul>{p.transfers.length > 0 && <p className="muted">الشجرة تُظهر انتقال الإرث فقط؛ البيع والهبة في الجدول الزمني أعلاه.</p>}</div>}
  </div>
}
