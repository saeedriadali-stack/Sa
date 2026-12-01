import { useMemo, useRef, useState } from 'react'
import { aiOn } from '../lib/aikey'
import { today } from '../lib/archive'
import { deleteFile, getFile, putFile } from '../lib/files'
import { LEVEL, LEVEL_CLASS, alreadyListed, checkLines, namesFromText, seizedPersons, seizuresCsv, seizuresFromRows, type Hit, type Line, type SeizureRow } from '../lib/seizure'
import { uid } from '../lib/store'
import type { DocFile, Seizure } from '../lib/types'
import { openBlob } from '../native'
import { useStore } from '../state'
import { Field, Section, download } from '../ui'

interface Draft { number: string; date: string; source: string; text: string; file?: DocFile; people: { name: string; idNo: string; amount: string }[] }

/** Register of seizure orders (الحجوزات) by person, and a check of any list of names against it. */
export default function Seizures() {
  const { db, update } = useStore()
  const [draft, setDraft] = useState<Draft | null>(null); const [busy, setBusy] = useState(''); const [note, setNote] = useState('')
  const [q, setQ] = useState(''); const [paste, setPaste] = useState('')
  const [result, setResult] = useState<{ from: string; lines: number; hits: Hit[] } | null>(null); const [checkNote, setCheckNote] = useState('')
  const letter = useRef<HTMLInputElement>(null), list = useRef<HTMLInputElement>(null)
  const active = db.seizures.filter(s => !s.lifted).length
  const shown = useMemo(() => { const k = q.trim(); return db.seizures.filter(s => !k || [s.name, s.idNo, s.number, s.source].some(v => v?.includes(k))).slice().sort((a, b) => Number(!!a.lifted) - Number(!!b.lifted) || a.name.localeCompare(b.name, 'ar')) }, [db.seizures, q])
  const inApp = useMemo(() => [...seizedPersons(db)].map(([id, v]) => ({ person: db.persons.find(p => p.id === id)!, ...v })), [db])
  const set = (id: string, fn: (s: Seizure) => void) => update(d => fn(d.seizures.find(s => s.id === id)!))
  const [editing, setEditing] = useState('')
  // A whole list of people brought in from an Excel sheet, shown for a look before it is saved.
  const sheet = useRef<HTMLInputElement>(null); const [incoming, setIncoming] = useState<{ from: string; list: SeizureRow[]; skipped: number; headed: boolean } | null>(null); const [sheetNote, setSheetNote] = useState<{ ok: boolean; text: string } | null>(null)
  const readSheet = async (files: FileList | null) => {
    const f = files?.[0]; if (!f) return
    setSheetNote(null); setIncoming(null)
    try { const { tableRows } = await import('../lib/officefile'); const got = seizuresFromRows(await tableRows(f)); if (!got.list.length) throw new Error('لم أجد أسماء في الملف. اجعل في الصف الأول عناوين الأعمدة (الاسم، رقم الهوية…) أو نزّل القالب واملأه.'); setIncoming({ from: f.name, ...got }) }
    catch (e) { setSheetNote({ ok: false, text: e instanceof Error ? e.message : String(e) }) } finally { if (sheet.current) sheet.current.value = '' }
  }
  const fresh = incoming ? incoming.list.filter((x, i) => !alreadyListed(db.seizures, x) && incoming.list.findIndex(o => (o.idNo && x.idNo ? o.idNo === x.idNo : o.name === x.name) && (o.number ?? '') === (x.number ?? '')) === i) : []
  const saveSheet = () => {
    if (!incoming) return
    update(d => { d.seizures.push(...fresh.map(x => ({ ...x, id: uid(), files: [], addedAt: today() }))) })
    setSheetNote({ ok: true, text: `أُضيف ${fresh.length} اسماً إلى سجل الحجوزات${incoming.list.length > fresh.length ? `، وتُرك ${incoming.list.length - fresh.length} موجوداً من قبل أو مكرراً في الملف` : ''}.` }); setIncoming(null)
  }
  const TEMPLATE = '\ufeffالاسم,رقم الهوية,رقم الكتاب,التاريخ,الجهة المصدرة,المبلغ,ملاحظات\r\nأحمد محمود سعيد عودة,912345678,512/2026,15/11/2026,دائرة تنفيذ قلقيلية,5000 شيكل,\r\n'
  const field = (x: Seizure, k: 'name' | 'idNo' | 'number' | 'date' | 'source' | 'amount' | 'notes') => ({ value: x[k] ?? '', onChange: (e: { target: { value: string } }) => set(x.id, y => { if (k === 'name') y.name = e.target.value; else y[k] = e.target.value || undefined }) })

  const readLetter = async (files: FileList | null) => {
    const picked = files?.[0]; if (!picked) return
    setNote(''); const file: DocFile = { id: uid(), name: picked.name, type: picked.type, size: picked.size }
    try {
      await putFile(file.id, picked)
      if (aiOn()) try {
        setBusy('القراءة بالذكاء الاصطناعي…')
        const ai = await import('../lib/ai'); const got = ai.seizuresFromAi(await ai.readSeizure(picked))
        setDraft({ number: got.number ?? '', date: got.date ?? '', source: got.source ?? '', text: got.text, file, people: got.people.length ? got.people.map(p => ({ name: p.name, idNo: p.idNo ?? '', amount: p.amount ?? '' })) : [{ name: '', idNo: '', amount: '' }] })
        setNote(got.people.length ? 'قرأه الذكاء الاصطناعي. راجع الأسماء قبل الحفظ.' : 'لم يجد الذكاء الاصطناعي اسماً محجوزاً عليه. أدخِل الاسم يدوياً.'); return
      } catch (e) { setNote(`${e instanceof Error ? e.message : String(e)} قُرئ على الجهاز بدلاً من ذلك.`) }
      const { readFile } = await import('../lib/reader'); const { extract } = await import('../lib/extract')
      const r = await readFile(picked, m => setBusy(m)); const x = extract(r.text); const names = namesFromText(r.text)
      setDraft({ number: x.number ?? '', date: x.date ?? '', source: x.sourceName ?? '', text: r.text, file, people: names.length ? names.map(n => ({ name: n.name, idNo: n.idNo ?? '', amount: '' })) : [{ name: '', idNo: '', amount: '' }] })
      setNote(n => [n, names.length ? 'هذه الأسماء اقتراح من قراءة الجهاز؛ صحّحها قبل الحفظ.' : r.text ? 'لم أتعرف على الاسم في النص. اكتبه يدوياً (النص المقروء أسفل).' : 'لم يُقرأ نص من الملف. اكتب الاسم يدوياً؛ الملف محفوظ مع السجل.'].filter(Boolean).join(' '))
    } catch (e) { setNote(e instanceof Error ? e.message : String(e)); await deleteFile(file.id).catch(() => {}) } finally { setBusy(''); if (letter.current) letter.current.value = '' }
  }
  const save = () => {
    if (!draft) return
    const people = draft.people.filter(p => p.name.trim().split(/\s+/).length >= 2)
    if (!people.length) { setNote('اكتب اسماً واحداً على الأقل من مقطعين فأكثر.'); return }
    update(d => { d.seizures.push(...people.map(p => ({ id: uid(), name: p.name.trim(), idNo: p.idNo.replace(/\D/g, '') || undefined, amount: p.amount.trim() || undefined, number: draft.number.trim() || undefined, date: draft.date || undefined, source: draft.source.trim() || undefined, text: draft.text || undefined, files: draft.file ? [draft.file] : [], addedAt: today() }))) })
    setNote(`حُفظ ${people.length} اسم في سجل الحجوزات.`); setDraft(null)
  }
  const cancel = async () => { if (draft?.file) await deleteFile(draft.file.id).catch(() => {}); setDraft(null); setNote('') }
  const remove = async (s: Seizure) => {
    if (!confirm(`حذف حجز «${s.name}» من السجل نهائياً؟ إن رُفع الحجز فالأفضل تعليمه «رُفع» ليبقى في السجل.`)) return
    for (const f of s.files) if (!db.seizures.some(o => o.id !== s.id && o.files.some(x => x.id === f.id))) await deleteFile(f.id).catch(() => {})
    update(d => { d.seizures = d.seizures.filter(x => x.id !== s.id) })
  }
  const run = (from: string, lines: Line[]) => { setResult({ from, lines: lines.length, hits: checkLines(db.seizures, lines) }); setCheckNote('') }
  const checkFile = async (files: FileList | null) => {
    const picked = files?.[0]; if (!picked) return
    setResult(null); setCheckNote('')
    try { setBusy('قراءة الملف…'); const { fileLines } = await import('../lib/officefile'); run(picked.name, await fileLines(picked, m => setBusy(m))) }
    catch (e) { setCheckNote(e instanceof Error ? e.message : String(e)) } finally { setBusy(''); if (list.current) list.current.value = '' }
  }
  const checkPaste = async () => { const { textLines } = await import('../lib/officefile'); run('النص الملصق', textLines(paste)) }

  return <>
    <div className="pagehead"><h1>⛔ الحجوزات</h1>
      <div className="actions">
        <span className="pill late">{active} حجز قائم</span>
        <button className="btn primary" onClick={() => { setDraft({ number: '', date: '', source: '', text: '', people: [{ name: '', idNo: '', amount: '' }] }); setNote('') }}>＋ حجز يدوياً</button>
        {db.seizures.length > 0 && <button className="btn" onClick={() => download(`seizures-${today()}.csv`, seizuresCsv(shown), 'text/csv;charset=utf-8')}>تصدير Excel</button>}
      </div>
    </div>

    <Section title="افحص ملف أسماء" note="ارفع كشف أسماء (Excel ‎.xlsx‎ أو Word ‎.docx‎ أو PDF أو صورة) أو الصق الأسماء، فيُعلَّم كل اسم عليه حجز قائم. الملف لا يُحفظ.">
      <div className="inline wrap">
        <input ref={list} type="file" hidden accept=".xlsx,.xlsm,.docx,.csv,.txt,.pdf,image/*" onChange={e => checkFile(e.target.files)} />
        <button className="btn primary" disabled={!!busy || !active} onClick={() => list.current?.click()}>📄 اختر ملف الأسماء…</button>
        {!active && <span className="muted">أضف حجزاً واحداً على الأقل أولاً.</span>}
      </div>
      <Field label="أو الصق الأسماء هنا (اسم في كل سطر)" wide><textarea rows={3} className="doctext" value={paste} onChange={e => setPaste(e.target.value)} /></Field>
      <button className="btn" disabled={!paste.trim() || !active} onClick={checkPaste}>افحص النص</button>
      {busy && !draft && <p className="muted" role="status">{busy}</p>}
      {checkNote && <p className="refuse" role="alert">{checkNote}</p>}
      {result && (result.hits.length ? <div className={'seizealert ' + LEVEL_CLASS[result.hits[0].level]} role="alert">
        <h3>⚠️ في «{result.from}»: {(['exact', 'three', 'two'] as const).map(l => { const n = result.hits.filter(h => h.level === l).length; return n ? `${n} ${LEVEL[l]}` : '' }).filter(Boolean).join('، ')}</h3>
        <ul className="rows">{result.hits.map((h, i) => <li key={i}><div className="srow">
          <span className={'pill ' + LEVEL_CLASS[h.level]}>{LEVEL[h.level]}</span>
          <span className="rmain"><b>{h.seizure.name}</b><small>{[h.seizure.number && `كتاب ${h.seizure.number}`, h.seizure.date, h.seizure.source].filter(Boolean).join(' — ') || 'بلا بيانات كتاب'}</small><small>{h.where}: {h.text}</small></span>
        </div></li>)}</ul>
        <p className="muted"><span className="pill m-red">أحمر</span> تطابق تام: الاسم المسجّل كله أو رقم الهوية. <span className="pill m-orange">برتقالي</span> تشابه في 3 أسماء: صيغة أقصر للاسم أو قريب له. <span className="pill m-yellow">أصفر</span> تشابه في اسمين: يشترك فيه كثيرون، فهو تنبيه للتحقق فقط.</p>
      </div> : <p className="note" role="status">✅ لا يوجد في «{result.from}» ({result.lines} سطر) اسم عليه حجز قائم. المطابقة بالاسم كما هو مكتوب؛ اسم كُتب بصيغة مختلفة كثيراً قد لا يُلتقط.</p>)}
    </Section>

    <Section title="📊 استيراد قائمة من Excel" note="ارفع ملف Excel ‎(.xlsx)‎ أو CSV فيه الأسماء المحجوز عليها، وأرقام هوياتهم وأي أعمدة أخرى تريدها. الأعمدة تُعرف من عناوينها في الصف الأول (الاسم، رقم الهوية، رقم الكتاب، التاريخ، الجهة، المبلغ، ملاحظات)، وأي عمود آخر يُحفظ في الملاحظات.">
      <div className="inline wrap">
        <input ref={sheet} type="file" hidden accept=".xlsx,.xlsm,.csv,.txt" onChange={e => readSheet(e.target.files)} />
        <button className="btn primary" onClick={() => sheet.current?.click()}>📊 اختر ملف Excel…</button>
        <button className="btn small" onClick={() => download('قالب-الحجوزات.csv', TEMPLATE, 'text/csv;charset=utf-8')}>نزّل قالباً فارغاً</button>
      </div>
      {sheetNote && <p className={sheetNote.ok ? 'note' : 'refuse'} role="status">{sheetNote.text}</p>}
      {incoming && <div className="gateform">
        <p className="ref">«{incoming.from}»: {incoming.list.length} اسماً{incoming.headed ? '' : ' (بلا صف عناوين؛ خمّنت عمود الاسم وعمود الهوية)'}{incoming.skipped ? `، وتُرك ${incoming.skipped} سطراً بلا اسم واضح` : ''}. الجديد منها {fresh.length}.</p>
        <div className="scroll"><table className="shares"><thead><tr><th>الاسم</th><th>الهوية</th><th>رقم الكتاب</th><th>التاريخ</th><th>الجهة</th><th>المبلغ</th><th>ملاحظات</th></tr></thead><tbody>
          {incoming.list.slice(0, 15).map((x, i) => <tr key={i} className={fresh.includes(x) ? '' : 'gone'}><td>{x.name}{!fresh.includes(x) && <span className="tag warn"> موجود</span>}</td><td dir="ltr">{x.idNo ?? ''}</td><td dir="ltr">{x.number ?? ''}</td><td>{x.date ?? ''}</td><td>{x.source ?? ''}</td><td>{x.amount ?? ''}</td><td>{x.notes ?? ''}</td></tr>)}
        </tbody></table>{incoming.list.length > 15 && <p className="muted">… و{incoming.list.length - 15} أخرى.</p>}</div>
        <div className="inline wrap"><button className="btn primary" disabled={!fresh.length} onClick={saveSheet}>احفظ {fresh.length} اسماً في السجل</button><button className="btn" onClick={() => setIncoming(null)}>إلغاء</button></div>
      </div>}
    </Section>

    <Section title="إضافة كتاب حجز" note={aiOn() ? 'ارفع كتاب الحجز (PDF أو صورة) فيقرؤه الذكاء الاصطناعي ويستخرج الأسماء لتراجعها قبل الحفظ.' : 'ارفع كتاب الحجز (PDF أو صورة) فيقرؤه التطبيق ويقترح الأسماء. القراءة أدق بتفعيل الذكاء الاصطناعي من الإعدادات.'}>
      <input ref={letter} type="file" hidden accept=".pdf,image/*" onChange={e => readLetter(e.target.files)} />
      {!draft && <button className="btn primary" disabled={!!busy} onClick={() => letter.current?.click()}>📥 اختر كتاب الحجز…</button>}
      {busy && <p className="muted" role="status">{busy}</p>}
      {note && <p className="note" role="status">{note}</p>}
      {draft && <div className="gateform">
        <div className="form">
          <Field label="رقم الكتاب"><input dir="ltr" value={draft.number} onChange={e => setDraft({ ...draft, number: e.target.value })} /></Field>
          <Field label="تاريخه"><input type="date" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })} /></Field>
          <Field label="الجهة المصدرة"><input value={draft.source} placeholder="دائرة تنفيذ قلقيلية…" onChange={e => setDraft({ ...draft, source: e.target.value })} /></Field>
        </div>
        {draft.people.map((p, i) => { const edit = (x: Partial<typeof p>) => setDraft({ ...draft, people: draft.people.map((o, j) => (j === i ? { ...o, ...x } : o)) }); return <div className="form" key={i}>
          <Field label={`المحجوز عليه ${draft.people.length > 1 ? i + 1 : ''}`} wide><input value={p.name} placeholder="الاسم الرباعي" onChange={e => edit({ name: e.target.value })} /></Field>
          <Field label="رقم الهوية"><input dir="ltr" inputMode="numeric" value={p.idNo} onChange={e => edit({ idNo: e.target.value })} /></Field>
          <Field label="المبلغ"><input value={p.amount} onChange={e => edit({ amount: e.target.value })} /></Field>
          {draft.people.length > 1 && <button className="btn small danger" aria-label={`حذف الاسم ${i + 1}`} onClick={() => setDraft({ ...draft, people: draft.people.filter((_, j) => j !== i) })}>✕</button>}
        </div> })}
        <div className="inline wrap">
          <button className="btn small" onClick={() => setDraft({ ...draft, people: [...draft.people, { name: '', idNo: '', amount: '' }] })}>＋ اسم آخر في الكتاب نفسه</button>
          <button className="btn primary" onClick={save}>حفظ في السجل</button><button className="btn" onClick={cancel}>إلغاء</button>
        </div>
        {draft.text && <details><summary>النص المقروء من الملف</summary><pre className="doctext">{draft.text}</pre></details>}
      </div>}
    </Section>

    {inApp.length > 0 && <Section title="أشخاص في التطبيق عليهم حجز" note="ملاك أو ورثة مسجلون في «القطع والإرث» تطابق أسماؤهم سجل الحجوزات.">
      <ul className="rows">{inApp.map(x => <li key={x.person.id}><div className="srow"><span className={'pill ' + LEVEL_CLASS[x.level]}>{LEVEL[x.level]}</span><span className="rmain"><b>{x.person.name}</b><small>الحجز باسم: {x.seizure.name}{x.seizure.number ? ` — كتاب ${x.seizure.number}` : ''}</small></span><a className="btn small" href="#/people">الأشخاص</a></div></li>)}</ul>
    </Section>}

    <Section title={`سجل الحجوزات (${db.seizures.length})`}>
      {db.seizures.length > 4 && <input className="search" placeholder="ابحث بالاسم أو الهوية أو رقم الكتاب" value={q} onChange={e => setQ(e.target.value)} aria-label="بحث في الحجوزات" />}
      {!db.seizures.length && <p className="muted">لا حجوزات بعد.</p>}
      <ul className="rows">{shown.map(s => <li key={s.id}><div className={'srow' + (s.lifted ? ' lifted' : '')}>
        <span className={'pill ' + (s.lifted ? 'replied' : 'late')}>{s.lifted ? 'رُفع' : 'قائم'}</span>
        <span className="rmain"><b>{s.name}</b><small>{[s.idNo && `هوية ${s.idNo}`, s.number && `كتاب ${s.number}`, s.date, s.source, s.amount].filter(Boolean).join(' — ') || 'بلا تفاصيل'}</small>{s.lifted && s.liftedAt && <small>رُفع الحجز في {s.liftedAt}</small>}</span>
        {s.files.map(f => <button key={f.id} className="btn small" onClick={async () => { const b = await getFile(f.id); if (b) await openBlob(f.name, b); else setNote('ملف الكتاب غير موجود على هذا الجهاز.') }}>📎 الكتاب</button>)}
        <button className="btn small" aria-expanded={editing === s.id} onClick={() => setEditing(editing === s.id ? '' : s.id)}>{editing === s.id ? 'تم' : '✏️ تعديل'}</button>
        <button className="btn small" onClick={() => set(s.id, x => { x.lifted = !x.lifted; x.liftedAt = x.lifted ? today() : undefined })}>{s.lifted ? 'أعده قائماً' : 'رُفع الحجز'}</button>
        <button className="btn small danger" aria-label={`حذف حجز ${s.name}`} onClick={() => remove(s)}>✕</button>
      </div>
        {editing === s.id && <div className="form editrow">
          <Field label="الاسم" wide><input {...field(s, 'name')} /></Field>
          <Field label="رقم الهوية"><input dir="ltr" inputMode="numeric" {...field(s, 'idNo')} /></Field>
          <Field label="رقم الكتاب"><input dir="ltr" {...field(s, 'number')} /></Field>
          <Field label="تاريخه"><input type="date" {...field(s, 'date')} /></Field>
          <Field label="الجهة المصدرة"><input {...field(s, 'source')} /></Field>
          <Field label="المبلغ"><input {...field(s, 'amount')} /></Field>
          <Field label="ملاحظات" wide><input {...field(s, 'notes')} /></Field>
        </div>}</li>)}</ul>
    </Section>
  </>
}
