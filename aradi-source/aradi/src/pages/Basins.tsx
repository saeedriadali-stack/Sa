import { useEffect, useMemo, useRef, useState } from 'react'
import { registryRepo } from '../auth'
import { doubtNote, fetchAuthority, type AuthorityFile } from '../lib/authority'
import { FB_PROBLEM, fetchFbPosts, rowsFromPosts, type FbFile } from '../lib/fbposts'
import { aiOn } from '../lib/aikey'
import { addDays, dueText, today } from '../lib/archive'
import { POSTING, POSTING_ORDER, SOURCE_OF, dedupePostings, filterPostings, isOpen, mergeTable, sameTable, objectionEnds, parsePost, postingStats, postingsCsv } from '../lib/office'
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
  const file = useRef<HTMLInputElement>(null); const [rightsOnly, setRightsOnly] = useState(true)
  /** Keeps what the user asked for: tables of rights only, unless they untick it. Says how many other rows were left out. */
  const keep = (rows: Draft[]) => { const kept = rightsOnly ? rows.filter(r => r.kind === 'rights') : rows; return { kept, left: rows.length - kept.length } }
  // The Land Authority's own list, collected for everyone twice a day and read here on opening the page.
  const [pla, setPla] = useState<{ file?: AuthorityFile; error?: string; busy?: boolean }>({}); const [since, setSince] = useState<'30' | 'year' | 'all'>('year')
  const loadPla = () => { if (!registryRepo()) return; setPla(p => ({ ...p, busy: true, error: undefined })); fetchAuthority(registryRepo()).then(file => setPla({ file }), e => setPla({ error: e instanceof Error ? e.message : String(e) })) }
  useEffect(loadPla, [])
  const plaFrom = since === '30' ? addDays(now, -30) : since === 'year' ? now.slice(0, 4) + '-01-01' : ''
  const asPosting = (i: AuthorityFile['items'][number]): Posting => ({ id: uid(), locality: i.village, blockNo: i.blockNo, blockName: i.blockName, quarterNo: i.quarterNo, quarter: i.quarter, kind: 'rights', postedAt: i.postedAt, source: 'authority', link: i.pdf, notes: [i.extra, doubtNote(i)].filter(Boolean).join(' — ') || undefined })
  // A table already in the register from a Facebook post or typed by hand is the same table: it is completed, not added twice.
  const plaFresh = useMemo(() => (pla.file?.items ?? []).filter(i => i.postedAt >= plaFrom).map(asPosting).filter(n => !db.postings.some(p => p.source === 'authority' && sameTable(p, n) && (p.quarterNo ?? '') === (n.quarterNo ?? ''))), [pla.file, db.postings, plaFrom]) // eslint-disable-line react-hooks/exhaustive-deps
  // A table taken earlier whose day on the site has since been corrected, or is now known to be doubtful.
  const plaFix = useMemo(() => (pla.file?.items ?? []).map(asPosting).flatMap(n => { const old = db.postings.find(p => p.source === 'authority' && p.link === n.link); return old && (old.postedAt !== n.postedAt || (!!n.notes?.includes('⚠') && !old.notes?.includes('⚠'))) ? [{ old, n }] : [] }), [pla.file, db.postings]) // eslint-disable-line react-hooks/exhaustive-deps
  const fixPla = () => { update(d => { for (const { old, n } of plaFix) { const p = d.postings.find(x => x.id === old.id); if (p) { p.postedAt = n.postedAt; p.notes = n.notes ?? p.notes } } }); setNote(`صُحّح ${plaFix.length} تاريخ تعليق بحسب الموقع.`) }
  const plaNew = plaFresh.filter(n => !db.postings.some(p => sameTable(p, n))), plaTwin = plaFresh.length - plaNew.length
  const addPla = () => {
    update(d => { for (const n of plaFresh) { const at = d.postings.findIndex(p => sameTable(p, n)); if (at < 0) d.postings.push(n); else d.postings[at] = { ...mergeTable(d.postings[at], n), id: d.postings[at].id } } })
    setNote(`أُضيف ${plaNew.length} جدول حقوق من موقع سلطة الأراضي${plaTwin ? `، ودُمج ${plaTwin} مع ما كان عندك من الفيسبوك أو الإدخال اليدوي` : ''}.`)
  }
  // The department's Facebook page, read through Facebook's API by a twice-daily job that uses the page admin's token.
  const [fb, setFb] = useState<{ file?: FbFile; error?: string; busy?: boolean }>({})
  const loadFb = () => { if (!registryRepo()) return; setFb(p => ({ ...p, busy: true, error: undefined })); fetchFbPosts(registryRepo()).then(file => setFb({ file }), e => setFb({ error: e instanceof Error ? e.message : String(e) })) }
  useEffect(loadFb, [])
  const fbRead = useMemo(() => rowsFromPosts(fb.file?.posts ?? [], db.settings.localities), [fb.file, db.settings.localities])
  const fbRows = useMemo(() => fbRead.rows.filter(r => !rightsOnly || r.kind === 'rights'), [fbRead, rightsOnly])
  // A table already known, from the site or from an earlier post, is the same table and is not added again.
  const fbNew = useMemo(() => fbRows.filter((r, i) => !db.postings.some(p => sameTable(p, r)) && fbRows.findIndex(o => sameTable(o, r)) === i), [fbRows, db.postings])
  const addFb = () => { update(d => { d.postings.push(...fbNew.map(r => ({ ...r, id: uid() }))) }); setNote(`أُضيف ${fbNew.length} حوضاً من منشورات صفحة الفيسبوك.`) }
  const repeats = useMemo(() => dedupePostings(db.postings).merged, [db.postings])
  const mergeRepeats = () => { update(d => { d.postings = dedupePostings(d.postings).list }); setNote(`دُمج ${repeats} سطر مكرر؛ بقي لكل حوض سطر واحد.`) }
  const shown = useMemo(() => filterPostings(db.postings, f), [db.postings, f])
  const stats = useMemo(() => postingStats(shown, days, now), [shown, days, now])
  const towns = [...new Set([...db.postings.map(p => p.locality), ...db.settings.localities])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar'))
  const set = (id: string, fn: (p: Posting) => void) => update(d => fn(d.postings.find(p => p.id === id)!))
  const tag = (rows: Omit<Posting, 'id' | 'source'>[]): Draft[] => rows.map(r => ({ ...r, source, link: link.trim() || undefined }))
  const show = (rows: Draft[], how: string, add = false) => {
    const { kept, left } = keep(rows); setDrafts(add ? [...(drafts ?? []), ...kept] : kept)
    setNote(kept.length ? `${how} وُجد ${kept.length} حوضاً${left ? `، وتُرك ${left} ليس جدول حقوق` : ''}. راجع الأسطر قبل الإضافة.` : left ? `${how} وُجد ${left} إعلاناً ليس تعليق جدول حقوق، فلم يُضف. أزل علامة «جداول الحقوق فقط» لإظهاره.` : 'لم أجد أرقام أحواض. أضف السطر يدوياً من «＋ حوض».')
  }
  const read = async (text: string) => {
    if (aiOn()) try {
      setBusy('القراءة بالذكاء الاصطناعي…'); const ai = await import('../lib/ai')
      show(tag(ai.postsFromAi(await ai.readPosting(text, db.settings.localities), now)), 'قرأه الذكاء الاصطناعي:'); return
    } catch (e) { setNote(`${e instanceof Error ? e.message : String(e)} قُرئ على الجهاز بدلاً من ذلك.`) } finally { setBusy('') }
    // Several posts pasted together are read one by one, split at blank lines, so each keeps its own town and date.
    const posts = text.split(/\n\s*\n+/).filter(t => t.trim()); const rows = posts.flatMap(t => parsePost(t, db.settings.localities, now))
    show(tag(rows.length ? rows : parsePost(text, db.settings.localities, now)), 'قراءة الجهاز:')
  }
  const readFile = async (list: FileList | null) => {
    const picked = [...(list ?? [])]; if (!picked.length) return
    const all: Draft[] = []; const problems: string[] = []
    try {
      for (const [i, one] of picked.entries()) {
        const n = picked.length > 1 ? `(${i + 1} من ${picked.length}) ` : ''
        try {
          if (aiOn()) try { setBusy(n + 'القراءة بالذكاء الاصطناعي…'); const ai = await import('../lib/ai'); all.push(...tag(ai.postsFromAi(await ai.readPosting(one, db.settings.localities), now))); continue }
            catch (e) { problems.push(`${one.name}: ${e instanceof Error ? e.message : String(e)} قُرئ على الجهاز.`) }
          const { readFile: rf } = await import('../lib/reader'); const r = await rf(one, m => setBusy(n + m)); all.push(...tag(parsePost(r.text, db.settings.localities, now)))
        } catch (e) { problems.push(`${one.name}: ${e instanceof Error ? e.message : String(e)}`) }
      }
      show(all, `قُرئ ${picked.length} ملف:`, true); if (problems.length) setNote(n => [n, ...problems].join(' '))
    } finally { setBusy(''); if (file.current) file.current.value = '' }
  }
  const dupe = (d: Draft) => db.postings.some(p => sameTable(p, d))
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

    {registryRepo() && <Section title="📡 موقع سلطة الأراضي" note="يجمع التطبيق مرتين في اليوم ما تنشره سلطة الأراضي من جداول حقوق معلّقة لبلدات المحافظة: البلدة، رقم الحوض واسمه، الحي، تاريخ التعليق، وملف الجدول. الجديد منها يظهر هنا لتضيفه بضغطة.">
      {pla.busy && <p className="reading" role="status"><span className="spin" aria-hidden />جلب بيانات سلطة الأراضي…</p>}
      {pla.error && <p className="refuse" role="alert">{pla.error} <button className="btn small" onClick={loadPla}>أعد المحاولة</button></p>}
      {pla.file && <>
        <p className="ref">{pla.file.governorate ? `محافظة ${pla.file.governorate} — ` : ''}{pla.file.items.length} جدول حقوق منشور على الموقع{pla.file.fetchedAt ? `، آخر تغيير رُصد في ${pla.file.fetchedAt.slice(0, 10)}` : ''}.</p>
        <div className="inline wrap noprint">
          <label className="field narrow"><span>المدة</span><select value={since} onChange={e => setSince(e.target.value as typeof since)}><option value="30">آخر 30 يوماً</option><option value="year">هذه السنة</option><option value="all">كل ما على الموقع</option></select></label>
          {plaFresh.length > 0 ? <button className="btn primary" onClick={addPla}>أضف {plaNew.length} جدولاً غير موجود في قائمتك{plaTwin ? ` وأكمل ${plaTwin} موجوداً` : ''}</button> : <span className="note">✅ قائمتك تضم كل ما نُشر في هذه المدة.</span>}
          {plaFix.length > 0 && <button className="btn" onClick={fixPla}>صحّح {plaFix.length} تاريخ تعليق في قائمتك</button>}
          <button className="btn small" disabled={pla.busy} onClick={loadPla}>تحديث</button>
        </div>
        {(pla.file.items.filter(i => i.doubt).length > 0) && <p className="todo">في {pla.file.items.filter(i => i.doubt).length} جدولاً تاريخ التعليق المكتوب على الموقع لا يتفق مع يوم رفع ملف الجدول (خطأ إدخال في الموقع على الأرجح). تُعلَّم بعلامة ⚠ في الملاحظات لتتحقق منها.</p>}
        {plaFresh.length > 0 && <div className="scroll"><table className="shares"><thead><tr><th>البلدة</th><th>الحوض</th><th>الحي</th><th>تاريخ التعليق</th><th>الجدول</th></tr></thead><tbody>
          {plaFresh.slice(0, 12).map((i, k) => <tr key={k}><td>{i.locality}</td><td>{i.blockNo}{i.blockName ? ` — ${i.blockName}` : ''}</td><td>{i.quarterNo ?? '—'}{i.quarter ? ` — ${i.quarter}` : ''}</td><td>{i.postedAt}{i.notes?.includes('⚠') && <span className="tag warn" title={i.notes}> ⚠ تحقق</span>}</td><td>{i.link && <a href={i.link} target="_blank" rel="noreferrer">فتح ↗</a>}</td></tr>)}
        </tbody></table>{plaFresh.length > 12 && <p className="muted">… و{plaFresh.length - 12} أخرى.</p>}</div>}
      </>}
    </Section>}

    {registryRepo() && <Section title="📘 صفحة الفيسبوك" note="تُقرأ منشورات صفحة الدائرة مرتين في اليوم عبر الربط الرسمي مع فيسبوك (برمز مدير الصفحة). إعلانات تعليق الجداول التي يذكر نصها رقم الحوض تظهر هنا لتضيفها؛ وما كان موجوداً من موقع السلطة لا يتكرر.">
      {fb.busy && <p className="reading" role="status"><span className="spin" aria-hidden />جلب منشورات الصفحة…</p>}
      {fb.error && <p className="todo" role="status">{fb.error} <button className="btn small" onClick={loadFb}>أعد المحاولة</button></p>}
      {fb.file?.problem && <p className="refuse" role="alert">{FB_PROBLEM[fb.file.problem] ?? 'تعذّرت قراءة الصفحة.'}</p>}
      {fb.file && !fb.file.problem && <>
        <p className="ref">{fb.file.page ? `${fb.file.page} — ` : ''}{fb.file.posts.length} منشوراً في آخر سنة{fb.file.fetchedAt ? `، آخر جديد رُصد في ${fb.file.fetchedAt.slice(0, 10)}` : ''}. فيها {fbRows.length} حوضاً معلناً.</p>
        <div className="inline wrap noprint">
          {fbNew.length > 0 ? <button className="btn primary" onClick={addFb}>أضف {fbNew.length} حوضاً غير موجود في قائمتك</button> : <span className="note">✅ لا جديد في المنشورات غير ما في قائمتك.</span>}
          <button className="btn small" disabled={fb.busy} onClick={loadFb}>تحديث</button>
        </div>
        {fbNew.length > 0 && <div className="scroll"><table className="shares"><thead><tr><th>البلدة</th><th>الحوض</th><th>الحي</th><th>تاريخ التعليق</th><th>المنشور</th></tr></thead><tbody>
          {fbNew.slice(0, 12).map((r, k) => <tr key={k}><td>{r.locality || '—'}</td><td>{r.blockNo}{r.blockName ? ` — ${r.blockName}` : ''}</td><td>{r.quarterNo ?? '—'}{r.quarter ? ` — ${r.quarter}` : ''}</td><td>{r.postedAt}</td><td>{r.link && <a href={r.link} target="_blank" rel="noreferrer">فتح ↗</a>}</td></tr>)}
        </tbody></table>{fbNew.length > 12 && <p className="muted">… و{fbNew.length - 12} أخرى.</p>}</div>}
        {fbRead.unread.length > 0 && <details><summary>{fbRead.unread.length} منشوراً عن الجداول لم يذكر نصه رقم الحوض (الإعلان صورة غالباً)</summary>
          <ul className="rows">{fbRead.unread.slice(0, 20).map(p => <li key={p.id}><div className="srow"><span className="rmain"><b>{p.createdAt}</b><small>{p.message.slice(0, 140) || 'منشور بصورة فقط'}</small></span><a className="btn small" href={p.url} target="_blank" rel="noreferrer">افتح المنشور ↗</a></div></li>)}</ul>
          <p className="muted">افتح المنشور، احفظ صورته، ثم ارفعها في «إضافة من إعلان منشور» أدناه ليقرأها التطبيق.</p></details>}
      </>}
    </Section>}

    <Section title="إضافة من إعلان منشور" note="افتح صفحة الفيسبوك أو موقع الهيئة، انسخ المنشورات أو القائمة كلها (عدة إعلانات دفعة واحدة) والصقها هنا، أو ارفع صور الإعلانات. يفرز التطبيق إعلانات تعليق جداول الحقوق ويستخرج البلدة والحوض والحي والتواريخ لتراجعها قبل الحفظ. موقع سلطة الأراضي يُقرأ تلقائياً في القسم أعلاه؛ ومنشورات صفحة الفيسبوك تُقرأ عبر الربط الرسمي في القسم أعلاه.">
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
        <button className="btn primary" disabled={!paste.trim() || !!busy} onClick={() => read(paste)}>استخرج الأحواض</button>
        <input ref={file} type="file" hidden multiple accept="application/pdf,image/*" onChange={e => readFile(e.target.files)} />
        <button className="btn" disabled={!!busy} onClick={() => file.current?.click()}>ارفع صور أو ملفات الإعلانات…</button>
        <label className="check"><input type="checkbox" checked={rightsOnly} onChange={e => setRightsOnly(e.target.checked)} /><span>جداول الحقوق فقط</span></label>
        {busy && <span className="reading" role="status"><span className="spin" aria-hidden />{busy}</span>}
      </div>
      {note && <p className="note" role="status">{note}</p>}
      {drafts && drafts.length > 0 && <>
        <div className="scroll"><table className="edit"><thead><tr><th>البلدة</th><th>الحوض</th><th>اسمه</th><th>رقم الحي</th><th>اسم الحي</th><th>النوع</th><th>تاريخ التعليق</th><th>آخر يوم للاعتراض</th><th></th></tr></thead><tbody>
          {drafts.map((d, i) => { const up = (x: Partial<Draft>) => setDrafts(drafts.map((y, k) => (k === i ? { ...y, ...x } : y))); return <tr key={i} className={dupe(d) ? 'gone' : ''}>
            <td><input list="towns" aria-label="البلدة" value={d.locality} onChange={e => up({ locality: e.target.value })} /></td>
            <td><input className="num" aria-label="رقم الحوض" value={d.blockNo} onChange={e => up({ blockNo: e.target.value })} /></td>
            <td><input aria-label="اسم الحوض" value={d.blockName ?? ''} onChange={e => up({ blockName: e.target.value || undefined })} /></td>
            <td><input className="num" aria-label="رقم الحي" value={d.quarterNo ?? ''} onChange={e => up({ quarterNo: e.target.value || undefined })} /></td>
            <td><input aria-label="اسم الحي" value={d.quarter ?? ''} onChange={e => up({ quarter: e.target.value || undefined })} /></td>
            <td><select aria-label="النوع" value={d.kind} onChange={e => up({ kind: e.target.value as PostingKind })}>{POSTING_ORDER.map(k => <option key={k} value={k}>{POSTING[k]}</option>)}</select></td>
            <td><input type="date" aria-label="تاريخ التعليق" value={d.postedAt} onChange={e => e.target.value && up({ postedAt: e.target.value })} /></td>
            <td><input type="date" aria-label="آخر يوم للاعتراض" value={d.endsAt ?? ''} onChange={e => up({ endsAt: e.target.value || undefined })} /></td>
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

    <Section title={`القائمة (${shown.length})`} note={`مدة الاعتراض ${days} يوماً من تاريخ التعليق (تُغيَّر من الإعدادات). للإضافة اليدوية اضغط «＋ حوض» أعلى الصفحة واملأ السطر.`} actions={<button className="btn small primary noprint" onClick={() => update(d => { d.postings.push({ id: uid(), locality: f.locality, blockNo: '', kind: 'rights', postedAt: now, source: 'manual' }) })}>＋ حوض يدوياً</button>}>
      {!db.postings.length && <p className="muted">القائمة فارغة. أضف من إعلان منشور أو من «＋ حوض».</p>}
      {db.postings.length > 0 && !shown.length && <p className="muted">لا شيء في هذه التصفية.</p>}
      {repeats > 0 && <p className="todo noprint" role="status">في القائمة {repeats} سطر مكرر (الحوض نفسه من الموقع ومن الفيسبوك أو الإدخال اليدوي). <button className="btn small primary" onClick={mergeRepeats}>ادمج المكرر</button></p>}
      <datalist id="towns">{towns.map(t => <option key={t} value={t} />)}</datalist>
      <div className="scroll"><table className="edit basins"><thead><tr><th>البلدة</th><th>الحوض</th><th>اسمه</th><th>رقم الحي</th><th>اسم الحي</th><th>النوع</th><th>تاريخ التعليق</th><th>ينتهي الاعتراض</th><th>المصدر</th><th>ملاحظات</th><th></th></tr></thead><tbody>
        {shown.map(p => { const open = isOpen(p, days, now), ends = objectionEnds(p, days); return <tr key={p.id}>
          <td><input list="towns" aria-label="البلدة" value={p.locality} onChange={e => set(p.id, x => { x.locality = e.target.value })} /></td>
          <td><input className="num" aria-label="رقم الحوض" value={p.blockNo} onChange={e => set(p.id, x => { x.blockNo = e.target.value })} /></td>
          <td><input aria-label="اسم الحوض" value={p.blockName ?? ''} onChange={e => set(p.id, x => { x.blockName = e.target.value || undefined })} /></td>
          <td><input className="num" aria-label="رقم الحي" value={p.quarterNo ?? ''} onChange={e => set(p.id, x => { x.quarterNo = e.target.value || undefined })} /></td>
          <td><input aria-label="اسم الحي" value={p.quarter ?? ''} onChange={e => set(p.id, x => { x.quarter = e.target.value || undefined })} /></td>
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
