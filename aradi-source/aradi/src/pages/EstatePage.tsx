import { useMemo, useState } from 'react'
import { REGIME, REL, REL_ORDER, personName, relLabel } from '../labels'
import { checkCertificate, computeEstate, relGender } from '../lib/estate'
import { lcmDen } from '../lib/frac'
import { computeParcel } from '../lib/parcel'
import { uid } from '../lib/store'
import type { Certificate, Estate, HeirEntry, Person, Regime, Rel } from '../lib/types'
import { useStore } from '../state'
import { Field, FracView, PersonPicker, Section, sharesOf } from '../ui'

export default function EstatePage({ personId }: { personId: string }) {
  const { db, update } = useStore()
  const [regime, setRegime] = useState<Regime>('sharia')
  const person = db.persons.find(p => p.id === personId)
  const e = db.estates.find(x => x.personId === personId)
  const used = useMemo(() => db.parcels.flatMap(parcel => computeParcel(db, parcel).steps.filter(s => s.kind === 'death' && s.personId === personId).map(step => ({ parcel, step }))), [db, personId])
  if (!person) return <p className="muted">الشخص غير موجود. <a href="#/people">الأشخاص</a></p>
  const setPerson = (fn: (p: Person) => void) => update(d => fn(d.persons.find(p => p.id === personId)!))
  const setE = (fn: (x: Estate) => void) => update(d => fn(d.estates.find(x => x.personId === personId)!))
  const open = () => update(d => {
    d.estates.push({ id: uid(), personId, heirs: [], cert: {}, exits: [], seq: d.estates.length })
    d.persons.find(p => p.id === personId)!.deceased = true
  })

  const head = <>
    <div className="pagehead"><div><a className="back" href="#/people">→ الأشخاص</a><h1>تركة {person.name || 'بلا اسم'}</h1></div></div>
    <Section title="المتوفى">
      <div className="form">
        <Field label="الاسم"><input value={person.name} onChange={ev => setPerson(p => { p.name = ev.target.value })} /></Field>
        <Field label="الجنس"><select value={person.gender} onChange={ev => setPerson(p => { p.gender = ev.target.value as 'm' | 'f' })}><option value="m">ذكر</option><option value="f">أنثى</option></select></Field>
        <Field label="تاريخ الوفاة" hint="يحدد ترتيب الوفيات. اتركه فارغاً إن لم يُعرف."><input type="date" value={person.deathDate ?? ''} onChange={ev => setPerson(p => { p.deathDate = ev.target.value || undefined; if (ev.target.value) p.deceased = true })} /></Field>
      </div>
    </Section>
  </>
  if (!e) return <>{head}<div className="card empty"><p>لم تُحصر تركة هذا الشخص بعد.</p><button className="btn primary" onClick={open}>حصر التركة وإدخال الورثة</button></div></>

  const result = computeEstate(db, e, regime)
  const heirPeople = [...new Set(e.heirs.filter(h => !h.predeceased && h.personId).map(h => h.personId))]
  const below = (id: string): string[] => e.heirs.filter(h => h.via === id).flatMap(h => [h.id, ...below(h.id)])
  const removeHeir = (id: string) => setE(x => { const gone = new Set([id, ...below(id)]); x.heirs = x.heirs.filter(h => !gone.has(h.id)) })
  const setHeir = (id: string, fn: (h: HeirEntry) => void) => setE(x => fn(x.heirs.find(h => h.id === id)!))
  const early = person.deathDate && Number(person.deathDate.slice(0, 4)) < 1976

  return <>
    {head}
    <Section title="الورثة" note="أدخِل كل من له صلة إرث. للحفيد: أدخِل أباه أو أمه أولاً وعلّمه «توفي قبل المورّث»، ثم أضف الحفيد واختر في عمود «من فروع» اسم أصله.">
      <div className="scroll"><table className="edit heirs"><thead><tr><th>الشخص</th><th>الصلة</th><th>من فروع</th><th>توفي قبل المورّث</th><th></th></tr></thead><tbody>
        {e.heirs.map(h => {
          const hp = db.persons.find(p => p.id === h.personId)
          const banned = new Set([h.id, ...below(h.id)])
          const hint = !h.predeceased && hp?.deathDate && person.deathDate && hp.deathDate <= person.deathDate
          return <tr key={h.id} className={h.predeceased ? 'gone' : ''}>
            <td><PersonPicker value={h.personId} gender={relGender(h.rel)} exclude={[personId]} onChange={v => setHeir(h.id, x => { x.personId = v })} /></td>
            <td><select value={h.rel} onChange={ev => setHeir(h.id, x => { x.rel = ev.target.value as Rel })}>
              {(h.via ? (['son', 'daughter'] as Rel[]) : REL_ORDER).map(r => <option key={r} value={r}>{REL[r]}</option>)}
            </select></td>
            <td><select value={h.via ?? ''} onChange={ev => setHeir(h.id, x => { x.via = ev.target.value || undefined; if (x.via && x.rel !== 'son' && x.rel !== 'daughter') x.rel = 'son' })}>
              <option value="">المتوفى مباشرة</option>
              {e.heirs.filter(o => !banned.has(o.id) && o.personId).map(o => <option key={o.id} value={o.id}>{personName(db, o.personId)}</option>)}
            </select></td>
            <td className="center"><input type="checkbox" aria-label="توفي قبل المورّث" checked={!!h.predeceased} onChange={ev => setHeir(h.id, x => { x.predeceased = ev.target.checked })} />{hint && <small className="hint">تاريخ وفاته أسبق</small>}</td>
            <td className="rowact">
              {h.personId && <a className="btn small" href={'#/estate/' + h.personId}>تركته</a>}
              <button className="btn small danger" onClick={() => removeHeir(h.id)} aria-label="حذف الوارث">✕</button>
            </td>
          </tr>
        })}
      </tbody></table></div>
      <button className="btn primary" onClick={() => setE(x => { x.heirs.push({ id: uid(), personId: '', rel: 'son' }) })}>＋ وارث</button>
    </Section>

    <div className="tabs" role="tablist">
      {(['sharia', 'intiqal'] as Regime[]).map(k => <button key={k} role="tab" aria-selected={regime === k} className={regime === k ? 'on' : ''} onClick={() => setRegime(k)}>{REGIME[k]} <small>{k === 'sharia' ? 'أرض ملك' : 'أرض أميرية'}</small></button>)}
    </div>

    <Section title={`المسألة — ${REGIME[regime]}`}>
      {!result.ok ? <p className="refuse">{result.message}</p> : (() => {
        const base = lcmDen(result.rows.map(r => r.share))
        return <><div className="scroll"><table className="shares"><thead><tr><th>الوارث</th><th>الصلة</th><th>النصيب</th><th>من {String(base)}</th><th>السبب</th></tr></thead><tbody>
          {result.rows.map((r, i) => { const h = e.heirs.find(x => x.id === r.entryId); return <tr key={i} className={r.share.n === 0n ? 'gone' : ''}>
            <td>{personName(db, r.personId)}</td><td>{h ? relLabel(db, e, h) : ''}</td><td><FracView f={r.share} /></td><td>{sharesOf(r.share, base)}</td><td className="reason">{r.reason}</td>
          </tr> })}
        </tbody></table></div>
        {result.notes.map((n, i) => <p key={i} className="note">{n}</p>)}</>
      })()}
      {regime === 'sharia' && <label className="check"><input type="checkbox" checked={!!e.wasiyya} onChange={ev => setE(x => { x.wasiyya = ev.target.checked })} />
        <span>وصية واجبة لأولاد الابن المتوفى قبل المورّث (بمقدار نصيب أبيهم، بحد أقصى الثلث){early && <b className="hint"> — تنبيه: الوفاة قبل 1976، والوصية الواجبة لم تكن مقرَّرة قانوناً.</b>}</span></label>}
    </Section>

    <CertPanel e={e} regime={regime} people={heirPeople} setE={setE} />

    <Section title="التخارج" note="وارث يخرج من التركة كلها فيؤول نصيبه إلى غيره من الورثة. يسري على كل قطع المتوفى.">
      {(e.exits ?? []).map((ex, i) => <div key={i} className="inline wrap">
        <select aria-label="المتخارج" value={ex.personId} onChange={ev => setE(x => { x.exits[i].personId = ev.target.value })}><option value="">— المتخارج —</option>{heirPeople.map(id => <option key={id} value={id}>{personName(db, id)}</option>)}</select>
        <span>لصالح</span>
        <select aria-label="لصالح" value={ex.to[0] ?? ''} onChange={ev => setE(x => { x.exits[i].to = ev.target.value ? [ev.target.value] : [] })}><option value="">كل الورثة الباقين بنسبة حصصهم</option>{heirPeople.filter(id => id !== ex.personId).map(id => <option key={id} value={id}>{personName(db, id)}</option>)}</select>
        <button className="btn small danger" onClick={() => setE(x => { x.exits.splice(i, 1) })} aria-label="حذف التخارج">✕</button>
      </div>)}
      <button className="btn" onClick={() => setE(x => { (x.exits ??= []).push({ personId: '', to: [] }) })}>＋ تخارج</button>
    </Section>

    {used.length > 0 && <Section title="القطع التي طُبّقت عليها هذه التركة">
      <ul className="plain">{used.map(({ parcel, step }, i) => <li key={i}><a href={'#/parcel/' + parcel.id}>{parcel.locality} — حوض {parcel.blockNo} / قطعة {parcel.parcelNo}</a>: كان يملك <FracView f={step.amount} />، وُزّعت حسب {REGIME[step.regime!]} ({step.source === 'certificate' ? 'حسب الحجة' : 'حساب التطبيق'})</li>)}</ul>
    </Section>}

    <p><button className="btn danger" onClick={() => { if (confirm('حذف حصر هذه التركة وورثتها؟')) update(d => { d.estates = d.estates.filter(x => x.personId !== personId) }) }}>حذف حصر التركة</button></p>
  </>
}

function CertPanel({ e, regime, people, setE }: { e: Estate; regime: Regime; people: string[]; setE(fn: (x: Estate) => void): void }) {
  const { db } = useStore()
  const cert = e.cert?.[regime]
  const check = checkCertificate(db, e, regime)
  const edit = (fn: (c: Certificate) => void) => setE(x => { x.cert ??= {}; const c = (x.cert[regime] ??= { rows: [], use: true }); fn(c) })
  const ids = [...new Set([...people, ...(cert?.rows.map(r => r.personId) ?? [])])]
  const setShares = (personId: string, shares: string) => edit(c => {
    const row = c.rows.find(r => r.personId === personId)
    if (row) row.shares = shares; else c.rows.push({ personId, shares })
    c.rows = c.rows.filter(r => r.shares.trim() !== '')
  })
  return <Section title={`التحقق من حجة حصر الإرث — ${REGIME[regime]}`} note="أدخِل الأسهم كما وردت في الحجة ليقارنها التطبيق بحسابه. هذا تحقق حسابي فقط؛ صحة صدور الحجة تُراجَع لدى المحكمة.">
    <div className="form">
      <Field label="رقم الحجة"><input value={cert?.number ?? ''} onChange={ev => edit(c => { c.number = ev.target.value })} /></Field>
      <Field label="المحكمة"><input value={cert?.court ?? ''} onChange={ev => edit(c => { c.court = ev.target.value })} /></Field>
      <Field label="تاريخها"><input type="date" value={cert?.date ?? ''} onChange={ev => edit(c => { c.date = ev.target.value })} /></Field>
      <Field label="أصل المسألة (عدد الأسهم)" hint="اتركه فارغاً ليُحسب من المجموع"><input className="num" inputMode="numeric" dir="ltr" value={cert?.base ?? ''} onChange={ev => edit(c => { c.base = ev.target.value })} /></Field>
    </div>
    {!ids.length ? <p className="muted">أضف الورثة أولاً.</p> : <div className="scroll"><table className="edit"><thead><tr><th>الوارث</th><th>أسهمه في الحجة</th><th>المقارنة بحساب التطبيق</th></tr></thead><tbody>
      {ids.map(id => {
        const row = check?.rows.find(r => r.personId === id)
        return <tr key={id}>
          <td>{personName(db, id)}{check?.unknownInCert.includes(id) && <span className="tag warn">ليس في قائمة الورثة</span>}</td>
          <td><input className="num" inputMode="numeric" dir="ltr" aria-label={`أسهم ${personName(db, id)}`} value={cert?.rows.find(r => r.personId === id)?.shares ?? ''} onChange={ev => setShares(id, ev.target.value)} /></td>
          <td>{!row ? (check?.missingInCert.includes(id) ? <span className="tag warn">له نصيب في الحساب ولم يرد في الحجة</span> : <span className="muted">—</span>)
            : row.match ? <span className="tag ok">مطابق ✓</span>
            : row.computed ? <span className="tag bad">فرق: الحجة <FracView f={row.cert} /> — الحساب <FracView f={row.computed} /></span>
            : <span className="muted">لا حساب للمقارنة</span>}</td>
        </tr>
      })}
    </tbody></table></div>}
    {check && <div className={'verdict ' + (check.allMatch ? 'ok' : 'bad')}>
      {check.allMatch ? 'الحجة مطابقة لحساب التطبيق.' : 'الحجة لا تطابق حساب التطبيق — راجع الفروق أعلاه.'}
      {!check.sumOk && <div>مجموع الأسهم المُدخلة {String(check.total)} لا يساوي أصل المسألة {String(check.base)}.</div>}
      {check.computedError && <div>تعذّر الحساب الآلي للمقارنة: {check.computedError}</div>}
    </div>}
    {cert && cert.rows.length > 0 && <label className="check"><input type="checkbox" checked={cert.use} onChange={ev => edit(c => { c.use = ev.target.checked })} /><span>اعتمد أنصبة الحجة في حساب القطع (بدل حساب التطبيق)</span></label>}
  </Section>
}
