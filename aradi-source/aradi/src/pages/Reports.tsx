import { useRef, useState } from 'react'
import { aiOn } from '../lib/aikey'
import { today } from '../lib/archive'
import { deleteFile, getFile, putFile } from '../lib/files'
import { MONTH_NAME, detectMonth, detectOffice, missingOffices, monthCsv, monthLabel, monthTable, monthWord, reportFor, suggestValues, yearCsv, yearTable } from '../lib/office'
import { uid } from '../lib/store'
import type { MonthlyReport } from '../lib/types'
import { openBlob, printPage } from '../native'
import { useStore } from '../state'
import { Section, download } from '../ui'

/** The offices' monthly figures, the department's monthly report built from them, and the yearly roll-up. */
export default function Reports() {
  const { db, update } = useStore()
  const [tab, setTab] = useState<'month' | 'year'>('month')
  const [month, setMonth] = useState(today().slice(0, 7))
  const [year, setYear] = useState(today().slice(0, 4)); const [office, setOffice] = useState('')
  const [busy, setBusy] = useState(''); const [log, setLog] = useState<string[]>([])
  const file = useRef<HTMLInputElement>(null)
  const { offices, indicators } = db.settings
  const ensure = (d: typeof db, of: string, m: string): MonthlyReport => { let r = d.reports.find(x => x.office === of && x.month === m); if (!r) { r = { id: uid(), office: of, month: m, values: {}, files: [] }; d.reports.push(r) } return r }
  const setValue = (of: string, id: string, text: string) => update(d => { const r = ensure(d, of, month); const v = Number(text); if (text.trim() === '' || !Number.isFinite(v)) delete r.values[id]; else r.values[id] = v })

  const scan = async (list: FileList | null) => {
    const files = [...(list ?? [])]; if (!files.length) return
    const out: string[] = []
    try {
      const { readFile } = await import('../lib/reader')
      for (const [i, f] of files.entries()) {
        const prefix = files.length > 1 ? `(${i + 1} من ${files.length}) ` : ''
        const fileId = uid(); await putFile(fileId, f)
        let text = '', ai: { office?: string; month?: string; values: Record<string, number>; notes?: string } | undefined
        if (aiOn()) try {
          setBusy(prefix + 'القراءة بالذكاء الاصطناعي…')
          const lib = await import('../lib/ai'); const got = lib.reportFromAi(await lib.readReport(f, offices, indicators), offices, indicators); ai = got; text = got.text
        } catch (e) { out.push(`${f.name}: ${e instanceof Error ? e.message : String(e)} قُرئ على الجهاز بدلاً من ذلك.`) }
        if (!ai) try { text = (await readFile(f, m => setBusy(prefix + m), false, 'table')).text } catch (e) { out.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`) }
        const foundMonth = ai?.month ?? detectMonth(text)
        const of = ai?.office ?? detectOffice(text, offices), m = foundMonth ?? month, values = ai?.values ?? suggestValues(text, indicators)
        if (!of) { out.push(`${f.name}: لم أتعرّف على المكتب. اختره من القائمة تحت الجدول ثم أعد الرفع، أو أدخل الأرقام يدوياً.`); await deleteFile(fileId).catch(() => {}); continue }
        update(d => { const r = ensure(d, of, m); r.files.push({ id: fileId, name: f.name, type: f.type, size: f.size }); r.text = text; if (ai?.notes && !r.notes) r.notes = ai.notes; for (const [k, v] of Object.entries(values)) if (r.values[k] === undefined) r.values[k] = v })
        out.push(`${f.name}: ${of} — ${monthLabel(m)} — قُرئ ${Object.keys(values).length} من ${indicators.length} بنود${ai ? ' بالذكاء الاصطناعي' : ''}${foundMonth ? '' : ' (لم أجد الشهر في الملف فوضعته في الشهر المعروض)'}.`)
        if (files.length === 1) setMonth(m)
      }
    } finally { setBusy(''); setLog(out); if (file.current) file.current.value = '' }
  }
  const rows = monthTable(db, month), missing = missingOffices(db, month)
  const years = [...new Set([year, today().slice(0, 4), ...db.reports.map(r => r.month.slice(0, 4))])].sort().reverse()

  return <>
    <div className="pagehead"><h1>📊 التقارير الشهرية والسنوية</h1>
      <div className="tabs noprint" role="tablist"><button role="tab" aria-selected={tab === 'month'} className={tab === 'month' ? 'on' : ''} onClick={() => setTab('month')}>شهري</button><button role="tab" aria-selected={tab === 'year'} className={tab === 'year' ? 'on' : ''} onClick={() => setTab('year')}>سنوي</button></div>
    </div>

    {tab === 'month' ? <>
      <Section title={`تقرير ${monthLabel(month)}`} actions={<span className="noprint inline wrap">
        <input type="month" aria-label="الشهر" value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
        <button className="btn small" onClick={() => download(`monthly-${month}.csv`, monthCsv(db, month), 'text/csv;charset=utf-8')}>Excel</button>
        <button className="btn small primary" onClick={() => download(`monthly-report-${month}.doc`, monthWord(db, month), 'application/msword')}>Word</button>
        <button className="btn small" onClick={() => printPage(`التقرير-الشهري-${month}`)}>🖨️</button></span>}>
        {missing.length > 0 && <p className="todo">لم يرد بعد تقرير: {missing.join('، ')}.</p>}
        <div className="scroll"><table className="edit grid"><thead><tr><th>البند</th>{offices.map(o => <th key={o}>{o}</th>)}<th>المجموع</th></tr></thead><tbody>
          {rows.map(r => <tr key={r.ind.id}><th scope="row">{r.ind.label}</th>
            {offices.map((o, i) => <td key={o}><input className="num" inputMode="numeric" aria-label={`${r.ind.label} — ${o}`} value={r.cells[i] ?? ''} onChange={e => setValue(o, r.ind.id, e.target.value)} /></td>)}
            <td className="total">{r.total}</td></tr>)}
        </tbody></table></div>
        {!indicators.length && <p className="muted">لا بنود. أضف بنود التقرير من <a href="#/settings">الإعدادات</a>.</p>}
      </Section>

      <Section title="إدخال تقارير المكاتب الممسوحة" note="ارفع ملفات PDF أو صور التقارير كلها مرة واحدة. التطبيق يتعرّف على المكتب والشهر من النص، ويضع الأرقام التي يجدها بجانب أسماء البنود في الخانات الفارغة. راجعها: قراءة الجداول الممسوحة ليست دقيقة دائماً." >
        <div className="inline wrap noprint">
          <input ref={file} type="file" hidden multiple accept="application/pdf,image/*" onChange={e => scan(e.target.files)} />
          <button className="btn primary" disabled={!!busy} onClick={() => file.current?.click()}>📥 ارفع تقارير المكاتب…</button>
          {busy && <span className="reading" role="status"><span className="spin" aria-hidden />{busy}</span>}
        </div>
        {log.length > 0 && <ul className="plain" role="status">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
        <div className="cols">{offices.map(o => { const r = reportFor(db, o, month); return <div key={o} className="officebox">
          <b>{o}</b> {r ? <span className="tag ok">ورد</span> : <span className="tag warn">لم يرد</span>}
          <ul className="files">{(r?.files ?? []).map(f => <li key={f.id}><span className="fname">{f.name}</span>
            <button className="btn small" onClick={async () => { const b = await getFile(f.id); if (b) await openBlob(f.name, b); else setLog(['الملف غير موجود على هذا الجهاز.']) }}>فتح</button>
            <button className="btn small danger noprint" aria-label={`حذف ${f.name}`} onClick={async () => { await deleteFile(f.id).catch(() => {}); update(d => { const x = d.reports.find(y => y.id === r!.id)!; x.files = x.files.filter(y => y.id !== f.id) }) }}>✕</button></li>)}</ul>
          <textarea rows={2} aria-label={`ملاحظات ${o}`} placeholder="ملاحظات المكتب" value={r?.notes ?? ''} onChange={e => update(d => { ensure(d, o, month).notes = e.target.value || undefined })} />
        </div> })}</div>
      </Section>

      <Section title="ملاحظات الدائرة على هذا الشهر" note="تظهر في آخر التقرير عند تصديره إلى Word أو طباعته.">
        <textarea className="doctext" rows={5} aria-label="ملاحظات الدائرة" value={db.monthNotes[month] ?? ''} onChange={e => update(d => { if (e.target.value) d.monthNotes[month] = e.target.value; else delete d.monthNotes[month] })} />
      </Section>
    </> : <Section title={`التقرير السنوي ${year}${office ? ` — ${office}` : ' — كل المكاتب'}`} actions={<span className="noprint inline wrap">
        <select aria-label="السنة" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select>
        <select aria-label="المكتب" value={office} onChange={e => setOffice(e.target.value)}><option value="">كل المكاتب</option>{offices.map(o => <option key={o}>{o}</option>)}</select>
        <button className="btn small" onClick={() => download(`yearly-${year}.csv`, yearCsv(db, year, office), 'text/csv;charset=utf-8')}>Excel</button>
        <button className="btn small" onClick={() => printPage(`التقرير-السنوي-${year}`)}>🖨️</button></span>}>
      <div className="scroll"><table className="shares grid"><thead><tr><th>البند</th>{MONTH_NAME.map(m => <th key={m}>{m}</th>)}<th>المجموع</th></tr></thead><tbody>
        {yearTable(db, year, office).map(r => <tr key={r.ind.id}><td>{r.ind.label}</td>{r.months.map((v, i) => <td key={i}>{v ?? '—'}</td>)}<td className="total">{r.total}</td></tr>)}
      </tbody></table></div>
    </Section>}
  </>
}
