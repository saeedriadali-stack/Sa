import { useMemo, useRef, useState } from 'react'
import { aiOn } from '../lib/aikey'
import { addDays, dueText, today } from '../lib/archive'
import { POSTING, POSTING_ORDER, SOURCE_OF, filterPostings, isOpen, objectionEnds, parsePost, postingStats, postingsCsv } from '../lib/office'
import { uid } from '../lib/store'
import type { Posting, PostingKind } from '../lib/types'
import { printPage } from '../native'
import { useStore } from '../state'
import { Field, Section, download } from '../ui'

type Draft = Omit<Posting, 'id'>
/** Register of posted block tables (الأحواض المعلّقة), by town and date, with quick statistics. */
export default function Basins() {
  const { db, update } = useStore()
  const now = today(), days = db.settings.postingDays
  const [f, setF] = useState<{ locality: string; kind: PostingKind | ''; from: string; to: string }>({ locality: '', kind: '', from: '', to: '' })
  const [paste, setPaste] = useState(''); const [source, setSource] = useState<Posting['source']>('facebook'); const [link, setLink] = useState('')
  const [drafts, setDrafts] = useState<Draft[] | null>(null); const [busy, setBusy] = useState(''); const [note, setNote] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const shown = useMemo(() => filterPostings(db.postings, f), [db.postings, f])
  const stats = useMemo(() => postingStats(shown, days, now), [shown, days, now])
  const towns = [...new Set([...db.postings.map(p => p.locality), ...db.settings.localities])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar'))
  const set = (id: string, fn: (p: Posting) => void) => update(d => fn(d.postings.find(p => p.id === id)!))
  const read = (text: string) => {
    const rows = parsePost(text, db.settings.localities, now).map(r => ({ ...r, source, link: link.trim() || undefined }))
    setDrafts(rows); setNote(rows.length ? '' : 'لم أجد أرقام أحواض في النص. أضف السطر يدوياً من «＋ حوض».')
  }
  const readFile = async (list: FileList | null) => {
    const picked = list?.[0]; if (!picked) return
    try {
      if (aiOn()) {
        try {
          setBusy('القراءة بالذكاء الاصطناعي…')
          const ai = await import('../lib/ai'); const got = await ai.readPosting(picked, db.settings.localities); const rows = ai.postsFromAi(got, now).map(r => ({ ...r, source, link: link.trim() || undefined }))
          setPaste(got.text); setDrafts(rows); setNote(rows.length ? 'قرأه الذكاء الاصطناعي. راجع الأسطر قبل الإضافة.' : 'لم يجد الذكاء الاصطناعي أحواضاً في الملف.'); return
        } catch (e) { setNote(`${e instanceof Error ? e.message : String(e)} قُرئ على الجهاز بدلاً من ذلك.`) }
      }
      const { readFile: rf } = await import('../lib/reader'); const r = await rf(picked, m => setBusy(m)); setPaste(r.text); read(r.text)
    }
    catch (e) { setNote(e instanceof Error ? e.message : String(e)) } finally { setBusy(''); if (file.current) file.current.value = '' }
  }
  const dupe = (d: Draft) => db.postings.some(p => p.locality === d.locality && p.blockNo === d.blockNo && p.kind === d.kind && p.postedAt === d.postedAt)
  const addDrafts = () => { const fresh = (drafts ?? []).filter(d => !dupe(d)); update(d => { d.postings.push(...fresh.map(x => ({ ...x, id: uid() }))) }); setNote(`أُضيف ${fresh.length} سطر${(drafts?.length ?? 0) > fresh.length ? '، وتُجوهل المكرر' : ''}.`); setDrafts(null); setPaste('') }
  const range = (from: string, to: string) => setF({ ...f, from, to })
  const max = Math.max(1, ...stats.byLocality.map(([, n]) => n))

  return <>
    <div className="pagehead"><h1>📋 الأحواض المعلّقة</h1>
      <div className="actions">
        <button className="btn primary" onClick={() => update(d => { d.postings.push({ id: uid(), locality: f.locality, blockNo: '', kind: 'rights', postedAt: now, source: 'manual' }) })}>＋ حوض</button>
        {db.postings.length > 0 && <><button className="btn" onClick={() => download(`posted-blocks-${now}.csv`, postingsCsv(shown, days), 'text/csv;charset=utf-8')}>تصدير Excel</button><button className="btn" onClick={() => printPage('الأحواض-المعلقة')}>🖨️ طباعة</button></>}
      </div>
    </div>

    <Section title="إضافة من إعلان منشور" note="الصق نص المنشور من صفحة الدائرة أو من موقع الهيئة، أو ارفع صورته أو ملفه، فيستخرج التطبيق البلدة وأرقام الأحواض والتاريخ لتراجعها قبل الحفظ.">
      <div className="inline wrap noprint">
        {db.settings.links.facebook ? <a className="btn small" href={db.settings.links.facebook} target="_blank" rel="noreferrer">فتح صفحة الفيسبوك ↗</a> : null}
        {db.settings.links.authority ? <a className="btn small" href={db.settings.links.authority} target="_blank" rel="noreferrer">فتح موقع الهيئة ↗</a> : null}
        {!db.settings.links.facebook && !db.settings.links.authority && <span className="muted">أضف رابط صفحة الفيسبوك وموقع الهيئة من <a href="#/settings">الإعدادات</a> ليظهرا هنا.</span>}
      </div>
      <textarea className="doctext noprint" rows={4} aria-label="نص الإعلان" placeholder="الصق نص الإعلان هنا…" value={paste} onChange={e => setPaste(e.target.value)} />
      <div className="form noprint">
        <Field label="المصدر"><select value={source} onChange={e => setSource(e.target.value as Posting['source'])}>{(Object.keys(SOURCE_OF) as Posting['source'][]).map(k => <option key={k} value={k}>{SOURCE_OF[k]}</option>)}</select></Field>
        <Field label="رابط المنشور (اختياري)"><input dir="ltr" type="url" placeholder="https://" value={link} onChange={e => setLink(e.target.value)} /></Field>
      </div>
      <div className="inline wrap noprint">
        <button className="btn primary" disabled={!paste.trim()} onClick={() => read(paste)}>استخرج الأحواض</button>
        <input ref={file} type="file" hidden accept="application/pdf,image/*" onChange={e => readFile(e.target.files)} />
        <button className="btn" disabled={!!busy} onClick={() => file.current?.click()}>ارفع صورة أو PDF للإعلان…</button>
        {busy && <span className="reading" role="status"><span className="spin" aria-hidden />{busy}</span>}
      </div>
      {note && <p className="note" role="status">{note}</p>}
      {drafts && drafts.length > 0 && <>
        <div className="scroll"><table className="edit"><thead><tr><th>البلدة</th><th>الحوض</th><th>اسمه</th><th>النوع</th><th>تاريخ التعليق</th><th></th></tr></thead><tbody>
          {drafts.map((d, i) => { const up = (x: Partial<Draft>) => setDrafts(drafts.map((y, k) => (k === i ? { ...y, ...x } : y))); return <tr key={i} className={dupe(d) ? 'gone' : ''}>
            <td><input list="towns" aria-label="البلدة" value={d.locality} onChange={e => up({ locality: e.target.value })} /></td>
            <td><input className="num" aria-label="رقم الحوض" value={d.blockNo} onChange={e => up({ blockNo: e.target.value })} /></td>
            <td><input aria-label="اسم الحوض" value={d.blockName ?? ''} onChange={e => up({ blockName: e.target.value || undefined })} /></td>
            <td><select aria-label="النوع" value={d.kind} onChange={e => up({ kind: e.target.value as PostingKind })}>{POSTING_ORDER.map(k => <option key={k} value={k}>{POSTING[k]}</option>)}</select></td>
            <td><input type="date" aria-label="تاريخ التعليق" value={d.postedAt} onChange={e => e.target.value && up({ postedAt: e.target.value })} /></td>
            <td className="rowact">{dupe(d) && <span className="tag warn">موجود</span>}<button className="btn small danger" aria-label="حذف السطر" onClick={() => setDrafts(drafts.filter((_, k) => k !== i))}>✕</button></td>
          </tr> })}
        </tbody></table></div>
        <div className="inline wrap"><button className="btn primary" onClick={addDrafts}>أضف إلى القائمة</button><button className="btn" onClick={() => setDrafts(null)}>إلغاء</button></div>
      </>}
    </Section>

    <Section title="بحث وإحصائيات">
      <div className="form noprint">
        <Field label="البلدة"><select value={f.locality} onChange={e => setF({ ...f, locality: e.target.value })}><option value="">كل البلدات</option>{towns.map(t => <option key={t} value={t}>{t}</option>)}</select></Field>
        <Field label="النوع"><select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value as PostingKind | '' })}><option value="">كل الأنواع</option>{POSTING_ORDER.map(k => <option key={k} value={k}>{POSTING[k]}</option>)}</select></Field>
        <Field label="من تاريخ"><input type="date" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></Field>
        <Field label="إلى تاريخ"><input type="date" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></Field>
      </div>
      <div className="chips noprint" role="group" aria-label="مدة سريعة">
        <button onClick={() => range(now.slice(0, 8) + '01', now)}>هذا الشهر</button><button onClick={() => range(addDays(now, -30), now)}>آخر 30 يوماً</button>
        <button onClick={() => range(now.slice(0, 4) + '-01-01', now)}>هذه السنة</button><button onClick={() => range('', '')}>كل المدة</button>
      </div>
      <p className="ref">{f.from || f.to ? `من ${f.from || 'البداية'} إلى ${f.to || 'اليوم'}` : 'كل المدة'}{f.locality ? ` — ${f.locality}` : ''}{f.kind ? ` — ${POSTING[f.kind]}` : ''}</p>
      <div className="tiles">
        <div className="tile plain"><span className="ticon" aria-hidden>📋</span><b>{stats.total}</b><span>حوض معلّق</span></div>
        <div className="tile olive"><span className="ticon" aria-hidden>🏘️</span><b>{stats.localities}</b><span>بلدة</span></div>
        <div className="tile warn"><span className="ticon" aria-hidden>⏳</span><b>{stats.open}</b><span>ضمن مدة الاعتراض الآن</span></div>
        {stats.byKind.map(([k, n]) => <div key={k} className="tile plain"><span className="ticon" aria-hidden>📑</span><b>{n}</b><span>{POSTING[k]}</span></div>)}
      </div>
      {stats.byLocality.length > 0 && <div className="bars">{stats.byLocality.map(([town, n]) => <div key={town} className="bar"><span>{town}</span><div><i style={{ width: `${(n / max) * 100}%` }} /></div><b>{n}</b></div>)}</div>}
    </Section>

    <Section title={`القائمة (${shown.length})`} note={`مدة الاعتراض ${days} يوماً من تاريخ التعليق (تُغيَّر من الإعدادات).`}>
      {!db.postings.length && <p className="muted">القائمة فارغة. أضف من إعلان منشور أو من «＋ حوض».</p>}
      {db.postings.length > 0 && !shown.length && <p className="muted">لا شيء في هذه التصفية.</p>}
      <datalist id="towns">{towns.map(t => <option key={t} value={t} />)}</datalist>
      <div className="scroll"><table className="edit basins"><thead><tr><th>البلدة</th><th>الحوض</th><th>اسمه</th><th>النوع</th><th>تاريخ التعليق</th><th>ينتهي الاعتراض</th><th>المصدر</th><th>ملاحظات</th><th></th></tr></thead><tbody>
        {shown.map(p => { const open = isOpen(p, days, now), ends = objectionEnds(p, days); return <tr key={p.id}>
          <td><input list="towns" aria-label="البلدة" value={p.locality} onChange={e => set(p.id, x => { x.locality = e.target.value })} /></td>
          <td><input className="num" aria-label="رقم الحوض" value={p.blockNo} onChange={e => set(p.id, x => { x.blockNo = e.target.value })} /></td>
          <td><input aria-label="اسم الحوض" value={p.blockName ?? ''} onChange={e => set(p.id, x => { x.blockName = e.target.value || undefined })} /></td>
          <td><select aria-label="النوع" value={p.kind} onChange={e => set(p.id, x => { x.kind = e.target.value as PostingKind })}>{POSTING_ORDER.map(k => <option key={k} value={k}>{POSTING[k]}</option>)}</select></td>
          <td><input type="date" aria-label="تاريخ التعليق" value={p.postedAt} onChange={e => e.target.value && set(p.id, x => { x.postedAt = e.target.value })} /></td>
          <td>{p.kind === 'rights' || p.kind === 'claims' ? <span className={'pill ' + (open ? 'soon' : 'none')} title={ends}>{open ? dueText({ replyDue: ends } as never, now) : `انتهى ${ends}`}</span> : '—'}</td>
          <td>{p.link ? <a href={p.link} target="_blank" rel="noreferrer">{SOURCE_OF[p.source]} ↗</a> : SOURCE_OF[p.source]}</td>
          <td><input aria-label="ملاحظات" value={p.notes ?? ''} onChange={e => set(p.id, x => { x.notes = e.target.value || undefined })} /></td>
          <td className="rowact"><button className="btn small danger noprint" aria-label="حذف" onClick={() => { if (confirm('حذف هذا السطر؟')) update(d => { d.postings = d.postings.filter(x => x.id !== p.id) }) }}>✕</button></td>
        </tr> })}
      </tbody></table></div>
    </Section>
  </>
}
