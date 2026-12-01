import { useEffect, useRef, useState } from 'react'
import { LEVEL, LEVEL_CLASS, checkLines } from '../lib/seizure'
import { defaultDue, splitByHand } from '../ingest'
import { aiOn } from '../lib/aikey'
import { KIND, KIND_ICON, KIND_ORDER, SOURCE, SOURCE_ORDER, STATUS, docTitle, dueText, holdHearing, nextSerial, sourceLabel, statusOf, today } from '../lib/archive'
import { extract } from '../lib/extract'
import { deleteFile, getFile, putFile } from '../lib/files'
import { uid } from '../lib/store'
import type { Doc, DocKind, DocSource } from '../lib/types'
import { openBlob, printPage } from '../native'
import { go, useStore } from '../state'
import { Field, Section } from '../ui'

export function replyTemplate(d: Doc): string {
  const what = docTitle(d)
  const land = [d.locality && `من أراضي ${d.locality}`, d.blockNo && `حوض رقم (${d.blockNo})`, d.parcelNo && `قطعة رقم (${d.parcelNo})`].filter(Boolean).join('، ')
  return `تحية طيبة وبعد،

بالإشارة إلى ${what}${d.date ? ` المؤرخ في ${d.date}` : ''}${land ? ` والمتعلق بـ${land}` : ''}، نبيّن لكم ما يلي:

1. 
2. 

وتفضلوا بقبول فائق الاحترام،`
}

export default function DocPage({ id }: { id: string }) {
  const { db, update } = useStore()
  const d = db.docs.find(x => x.id === id)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState(() => sessionStorage.getItem('aradi-note-' + id) ?? '')
  useEffect(() => { sessionStorage.removeItem('aradi-note-' + id) }, [id])
  if (!d) return <p className="muted">الكتاب غير موجود. <a href="#/archive">الأرشيف</a></p>
  const now = today(), st = statusOf(d, now)
  const held = d.parties ? checkLines(db.seizures, [{ where: '', text: d.parties }]) : []
  const set = (fn: (x: Doc) => void) => update(db2 => fn(db2.docs.find(x => x.id === id)!))
  const text = (k: 'number' | 'outNumber' | 'subject' | 'parties' | 'locality' | 'blockNo' | 'parcelNo' | 'notes' | 'sourceName' | 'requested') =>
    ({ value: d[k] ?? '', onChange: (e: { target: { value: string } }) => set(x => { x[k] = e.target.value || undefined }) })
  const date = (k: 'date' | 'nextHearing' | 'replyDue' | 'repliedAt') =>
    ({ type: 'date', value: d[k] ?? '', onChange: (e: { target: { value: string } }) => set(x => { x[k] = e.target.value || undefined }) })
  const setKind = (kind: DocKind) => update(db2 => {
    const x = db2.docs.find(y => y.id === id)!; if (x.kind === kind) return
    x.serial = nextSerial({ ...db2, docs: db2.docs.filter(y => y.id !== id) }, kind); x.kind = kind
    if (kind === 'decision' && !x.replied) x.needsReply = false
    if (x.needsReply) x.replyDue = defaultDue(db2, kind, x.receivedAt)
  })
  const toggleReplied = () => set(x => { x.replied = !x.replied; x.repliedAt = x.replied ? today() : undefined })
  const openFile = async (fileId: string) => {
    const blob = await getFile(fileId)
    if (!blob) { setNote('الملف غير موجود على هذا الجهاز (ربما استُوردت البيانات بلا ملفات).'); return }
    await openBlob(d.files.find(f => f.id === fileId)?.name ?? 'file', blob).catch(e => setNote('تعذّر فتح الملف: ' + (e instanceof Error ? e.message : String(e))))
  }
  const reread = async (fileId: string, fill: boolean, asImage = false) => {
    const blob = await getFile(fileId); const meta = d.files.find(f => f.id === fileId)
    if (!blob || !meta) { setNote('الملف غير موجود على هذا الجهاز.'); return }
    try {
      const { readFile } = await import('../lib/reader')
      const r = await readFile(new File([blob], meta.name, { type: meta.type }), m => setBusy(m), asImage)
      set(x => { x.text = [fill ? '' : x.text, r.text].filter(Boolean).join('\n\n') })
      setNote(r.text ? (r.pagesRead < r.pages ? `قُرئت أول ${r.pagesRead} صفحات من ${r.pages}.` : 'تمت القراءة.') : 'لم يُعثر على نص مقروء.')
    } catch (e) { setNote(e instanceof Error ? e.message : String(e)) } finally { setBusy('') }
  }
  const readWithAi = async (fileId: string) => {
    const blob = await getFile(fileId); const meta = d.files.find(f => f.id === fileId)
    if (!blob || !meta) { setNote('الملف غير موجود على هذا الجهاز.'); return }
    try {
      setBusy('القراءة بالذكاء الاصطناعي…')
      const ai = await import('../lib/ai'); const got = ai.docFromAi(await ai.readDocument(new File([blob], meta.name, { type: meta.type })))
      set(x => { x.text = got.text; for (const [k, v] of Object.entries(got)) if (k !== 'text' && k !== 'kind' && k !== 'source' && v !== undefined && !(x as unknown as Record<string, unknown>)[k]) (x as unknown as Record<string, unknown>)[k] = v })
      if (got.kind && d.kind === 'letter') setKind(got.kind)
      setNote('قرأه الذكاء الاصطناعي وملأ الحقول الفارغة. راجعها.')
    } catch (e) { setNote(e instanceof Error ? e.message : String(e)) } finally { setBusy('') }
  }
  const addFiles = async (list: FileList | null) => {
    for (const file of [...(list ?? [])]) {
      const fileId = uid(); await putFile(fileId, file)
      set(x => { x.files.push({ id: fileId, name: file.name, type: file.type, size: file.size }) })
    }
    if (input.current) input.current.value = ''
  }
  const fillFromText = () => {
    const f = extract(d.text ?? ''); const got = Object.keys(f).length
    set(x => { for (const [k, v] of Object.entries(f)) if (k !== 'kind' && !(x as unknown as Record<string, unknown>)[k]) (x as unknown as Record<string, unknown>)[k] = v })
    if (f.kind && d.kind === 'letter') setKind(f.kind)
    setNote(got ? 'مُلئت الحقول الفارغة مما وُجد في النص. راجعها.' : 'لم يُعثر في النص على بيانات يمكن استخراجها.')
  }
  const splitFile = async (fileId: string, name: string) => {
    const blob = await getFile(fileId); if (!blob) { setBusy(''); alert('الملف غير موجود على هذا الجهاز.'); return }
    const ranges = prompt('اكتب صفحات كل كتاب مع مرفقاته، مفصولة بفواصل.\nمثال: 1-3, 4-6, 7-10', ''); if (!ranges?.trim()) return
    try {
      setBusy('فصل الملف…')
      const made = await splitByHand(db, new File([blob], name, { type: 'application/pdf' }), ranges, m => setBusy(m))
      const emptied = d.files.length === 1
      await deleteFile(fileId).catch(() => {})
      update(x => { x.docs.push(...made.map(m => m.doc)); if (emptied) x.docs = x.docs.filter(o => o.id !== d.id); else { const me = x.docs.find(o => o.id === d.id); if (me) me.files = me.files.filter(y => y.id !== fileId) } })
      alert(`فُصل الملف إلى ${made.length} كتب، كلٌّ في سجل مستقل.${emptied ? ' حُذف السجل الأصلي لأنه لم يبقَ فيه ملف.' : ''}`); go('archive')
    } catch (e) { alert(e instanceof Error ? e.message : String(e)) } finally { setBusy('') }
  }
  const remove = async () => {
    if (!confirm('حذف هذا الكتاب وملفاته من الأرشيف نهائياً؟')) return
    for (const f of d.files) await deleteFile(f.id).catch(() => {})
    update(db2 => { db2.docs = db2.docs.filter(x => x.id !== id) }); go('archive')
  }
  const match = d.blockNo && d.parcelNo ? db.parcels.find(p => p.blockNo === d.blockNo && p.parcelNo === d.parcelNo) : undefined

  return <>
    <div className="pagehead">
      <div><a className="back" href="#/archive">→ الأرشيف</a><h1><span aria-hidden>{KIND_ICON[d.kind]}</span> {docTitle(d)} <small>{sourceLabel(d)}</small></h1></div>
      <span className={'pill big ' + st}>{STATUS[st]}{st !== 'replied' && st !== 'none' && d.replyDue ? ` — ${dueText(d, now)}` : ''}</span>
    </div>
    {note && <p className="note" role="status">{note} <button className="btn small" onClick={() => setNote('')}>إخفاء</button></p>}
    {d.text !== undefined && d.files.length > 0 && !d.subject && <p className="todo">البيانات أدناه اقترحها التطبيق من قراءة الملف. راجعها وصحّح ما يلزم؛ قراءة الصور والخط العربي ليست دقيقة دائماً.</p>}

    <Section title="الرد والمواعيد">
      <div className="replybar">
        <button className={'bigtoggle ' + (d.replied ? 'done' : '')} onClick={toggleReplied} aria-pressed={d.replied}>{d.replied ? '✅ تم الرد' : '⬜ لم يُرد عليه بعد — اضغط عند الرد'}</button>
        <label className="check"><input type="checkbox" checked={d.needsReply} onChange={e => set(x => { x.needsReply = e.target.checked; if (x.needsReply && !x.replyDue) x.replyDue = defaultDue(db, x.kind, x.receivedAt) })} /><span>يحتاج رداً</span></label>
      </div>
      <div className="form">
        <Field label="الموعد المفترض للرد" hint={d.needsReply && !d.replied ? dueText(d, now) : undefined}><input {...date('replyDue')} disabled={!d.needsReply} /></Field>
        <Field label="تاريخ الرد الفعلي"><input {...date('repliedAt')} disabled={!d.replied} /></Field>
        <Field label="رقم كتاب الرد الصادر"><input dir="ltr" className="num wide" {...text('outNumber')} disabled={!d.replied} /></Field>
        <Field label="موعد الجلسة القادمة" hint={d.nextHearing && d.nextHearing < now ? 'هذا الموعد مضى — سجّل ما جرى فيها ثم حدد التالية' : undefined}><input {...date('nextHearing')} /></Field>
      </div>
      <div className="form"><Field label="المطلوب من الدائرة" wide><input {...text('requested')} /></Field></div>
      {d.evidence && <details className="evidence"><summary>من أين أُخذت التواريخ؟ (راجعها مقابل الكتاب)</summary><pre className="doctext">{d.evidence}</pre></details>}
      <h3>سجل الجلسات</h3>
      {!(d.hearings?.length) && <p className="muted">لا جلسات مسجّلة بعد.</p>}
      {(d.hearings ?? []).map((h, i) => <div key={i} className="inline wrap hearing">
        <input type="date" aria-label="تاريخ الجلسة" value={h.date} onChange={e => set(x => { if (e.target.value) x.hearings![i].date = e.target.value })} />
        <input className="grow" aria-label="ما جرى في الجلسة" placeholder="ما جرى فيها (أُجّلت، قُدّم الرد، صدر قرار…)" value={h.note ?? ''} onChange={e => set(x => { x.hearings![i].note = e.target.value || undefined })} />
        <button className="btn small danger" aria-label="حذف الجلسة" onClick={() => set(x => { x.hearings!.splice(i, 1) })}>✕</button>
      </div>)}
      <div className="inline wrap">
        <button className="btn" disabled={!d.nextHearing} onClick={() => { const note = prompt('ما الذي جرى في جلسة ' + d.nextHearing + '؟ (اختياري)'); if (note !== null) set(x => holdHearing(x, note)) }}>✔ انعقدت الجلسة — انقلها إلى السجل</button>
        <button className="btn" onClick={() => set(x => { (x.hearings ??= []).push({ date: today() }) })}>＋ جلسة سابقة</button>
      </div>
    </Section>

    <Section title="بيانات الكتاب">
      <div className="form">
        <Field label="النوع"><select value={d.kind} onChange={e => setKind(e.target.value as DocKind)}>{KIND_ORDER.map(k => <option key={k} value={k}>{KIND[k]}</option>)}</select></Field>
        <Field label="الجهة الوارد منها"><select value={d.source} onChange={e => set(x => { x.source = e.target.value as DocSource })}>{SOURCE_ORDER.map(k => <option key={k} value={k}>{SOURCE[k]}</option>)}</select></Field>
        {d.source === 'other' && <Field label="اسم الجهة"><input {...text('sourceName')} /></Field>}
        <Field label="الرقم المدوَّن على الكتاب" hint={d.number ? undefined : `بلا رقم: يؤرشف برقم ${KIND[d.kind]} ${d.serial}`}><input dir="ltr" className="num wide" placeholder="45/2025" {...text('number')} /></Field>
        <Field label="تاريخ الكتاب"><input {...date('date')} /></Field>
        <Field label="تاريخ الورود"><input type="date" value={d.receivedAt} onChange={e => set(x => { if (e.target.value) x.receivedAt = e.target.value })} /></Field>
        <Field label="الموضوع" wide><input {...text('subject')} /></Field>
        <Field label="الأطراف (المعترض / المستدعي)" wide><input {...text('parties')} /></Field>
        {held.length > 0 && <p className={'seizealert ' + LEVEL_CLASS[held[0].level]} role="alert">⛔ بين أطراف هذا الكتاب وسجل الحجوزات القائمة: {held.map((h, i) => <span key={i}><span className={'pill ' + LEVEL_CLASS[h.level]}>{LEVEL[h.level]}</span> {h.seizure.name}{h.seizure.number ? ` (كتاب ${h.seizure.number})` : ''}{i < held.length - 1 ? '؛ ' : ''}</span>)}. <a href="#/seizures">سجل الحجوزات</a></p>}
        <Field label="البلدة"><input {...text('locality')} /></Field>
        <Field label="رقم الحوض"><input inputMode="numeric" {...text('blockNo')} /></Field>
        <Field label="رقم القطعة"><input inputMode="numeric" {...text('parcelNo')} /></Field>
        <Field label="القطعة في التطبيق" hint={!d.parcelId && match ? 'توجد قطعة بنفس الحوض والرقم' : undefined}>
          <select value={d.parcelId ?? ''} onChange={e => set(x => { x.parcelId = e.target.value || undefined })}><option value="">غير مربوط</option>{db.parcels.map(p => <option key={p.id} value={p.id}>{p.locality} — حوض {p.blockNo} / قطعة {p.parcelNo}</option>)}</select>
        </Field>
        <Field label="ملاحظات" wide><textarea rows={2} {...text('notes')} /></Field>
      </div>
      {d.parcelId && <a className="btn small" href={'#/parcel/' + d.parcelId}>🗺️ فتح القطعة وحصصها</a>}
      {!d.parcelId && match && <button className="btn small" onClick={() => set(x => { x.parcelId = match.id })}>ربط بالقطعة {match.locality} {match.blockNo}/{match.parcelNo}</button>}
    </Section>

    <Section title="الملفات" note="الملفات محفوظة على هذا الجهاز فقط.">
      <ul className="files">{d.files.map(f => <li key={f.id}>
        <span aria-hidden>{f.type === 'application/pdf' ? '📄' : '🖼️'}</span><span className="fname">{f.name}</span><small>{(f.size / 1024).toFixed(0)} ك.ب</small>
        <button className="btn small" onClick={() => openFile(f.id)}>فتح</button>
        <button className="btn small" disabled={!!busy} onClick={() => reread(f.id, d.files.length === 1)}>قراءة النص</button>
        {aiOn() && <button className="btn small primary" disabled={!!busy} onClick={() => readWithAi(f.id)}>✨ قراءة بالذكاء الاصطناعي</button>}
        {f.type === 'application/pdf' && <button className="btn small" disabled={!!busy} title="إن ظهر نص الملف مشوَّهاً، يُقرأ كصورة" onClick={() => reread(f.id, d.files.length === 1, true)}>قراءة كصورة</button>}
        {f.type === 'application/pdf' && <button className="btn small" disabled={!!busy} title="الملف يضم أكثر من كتاب؟ حدّد صفحات كل كتاب ليصير كلٌّ في سجل مستقل" onClick={() => splitFile(f.id, f.name)}>✂️ افصل إلى كتب</button>}
        <button className="btn small danger" aria-label={`حذف ${f.name}`} onClick={async () => { if (confirm('حذف هذا الملف؟')) { await deleteFile(f.id).catch(() => {}); set(x => { x.files = x.files.filter(y => y.id !== f.id) }) } }}>✕</button>
      </li>)}</ul>
      {busy && <p className="reading" role="status"><span className="spin" aria-hidden />{busy}</p>}
      <input ref={input} type="file" hidden multiple accept="application/pdf,image/*" onChange={e => addFiles(e.target.files)} />
      <button className="btn" onClick={() => input.current?.click()}>＋ إرفاق ملف</button>
    </Section>

    <Section title="النص المقروء من الملف" note="يُستعمل في البحث. صحّحه إن لزم، ثم اضغط «املأ الحقول» لاستخراج الرقم والتواريخ والحوض والقطعة منه."
      actions={<button className="btn small" onClick={fillFromText} disabled={!d.text}>املأ الحقول الفارغة من النص</button>}>
      <textarea className="doctext" rows={8} aria-label="النص المقروء" value={d.text ?? ''} onChange={e => set(x => { x.text = e.target.value })} />
    </Section>

    <Section title="تجهيز الرد" actions={<><button className="btn small" onClick={() => { if (!d.replyText?.trim() || confirm('استبدال نص الرد الحالي بالقالب؟')) set(x => { x.replyText = replyTemplate(x) }) }}>ابدأ من القالب</button><a className="btn small primary" href={'#/reply/' + d.id}>🖨️ معاينة وطباعة</a></>}
      note="يُطبع على ورقة بترويسة الدائرة والتوقيع المحدَّدين في الإعدادات.">
      <textarea className="doctext" rows={10} aria-label="نص الرد" placeholder="اكتب نص الرد هنا، أو ابدأ من القالب." value={d.replyText ?? ''} onChange={e => set(x => { x.replyText = e.target.value })} />
    </Section>

    <p><button className="btn danger" onClick={remove}>حذف الكتاب من الأرشيف</button></p>
  </>
}

export function ReplyPrint({ id }: { id: string }) {
  const { db, update } = useStore()
  const d = db.docs.find(x => x.id === id)
  if (!d) return <main><p className="muted">الكتاب غير موجود. <a href="#/archive">الأرشيف</a></p></main>
  const o = db.settings.office
  const court = d.source === 'other' ? d.sourceName || '................' : SOURCE[d.source]
  return <main className="report letter">
    <div className="noprint actions">
      <a className="btn" href={'#/doc/' + d.id}>→ رجوع</a><button className="btn primary" onClick={() => printPage('رد-' + (d.number ?? d.serial).toString().replace('/', '-'))}>طباعة / حفظ PDF</button>
      {!d.replied && <button className="btn" onClick={() => update(x => { const y = x.docs.find(z => z.id === id)!; y.replied = true; y.repliedAt = today() })}>✅ علّم «تم الرد»</button>}
      {!o.signatory && <a href="#/settings">أضف الترويسة والتوقيع من الإعدادات</a>}
    </div>
    <header className="letterhead">{o.authority && <div>{o.authority}</div>}<div className="office">{o.name}</div></header>
    <div className="lettermeta"><span>التاريخ: {d.repliedAt ?? today()}</span><span>الإشارة: {docTitle(d)}</span></div>
    <p className="to">السادة {court} المحترمين</p>
    <p className="subject">الموضوع: الرد على {docTitle(d)}{d.subject ? ` — ${d.subject}` : ''}</p>
    <div className="letterbody">{(d.replyText?.trim() || replyTemplate(d)).split('\n').map((line, i) => <p key={i}>{line || ' '}</p>)}</div>
    <div className="signature"><div>{o.signatory || '................................'}</div><div>{o.title || 'مدير الدائرة'}</div></div>
  </main>
}
