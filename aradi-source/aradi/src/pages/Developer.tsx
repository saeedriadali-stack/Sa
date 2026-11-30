import { useState } from 'react'
import { STOP_LIST_PATH, devName, devPub, registryRepo, useAuth } from '../auth'
import { addDays, today } from '../lib/archive'
import { issue, parseRequest, signList, type RequestInfo } from '../lib/license'
import { ghToken, publishStopList, setGhToken } from '../lib/publish'
import { AUTO_AFTER_HOURS, UPDATES_PATH, approveFor, fetchApprovals, versionUrl, type Approvals } from '../lib/update'
import { Field, Section, download } from '../ui'

/** `deleted` entries are hidden but kept, so the device stays on the stop list. */
interface Entry { request: RequestInfo; approved: string; expires?: string; code: string; status?: 'suspended' | 'deleted' }
const KEY = 'aradi-dev-registry-v1'
const loadRegistry = (): Entry[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const TERMS: [string, string][] = [['365', 'سنة'], ['180', 'ستة أشهر'], ['30', 'شهر'], ['', 'بلا انتهاء'], ['date', 'تاريخ أحدده']]

export default function Developer() {
  const auth = useAuth()
  const [list, setList] = useState<Entry[]>(loadRegistry)
  const [upd, setUpd] = useState<{ build?: string; at?: string; approvals?: Approvals; note?: { ok: boolean; text: string } }>({}); const [updDevice, setUpdDevice] = useState('')
  const repoName = registryRepo()
  const loadUpdates = async () => {
    try {
      const res = await fetch(`${versionUrl(repoName)}?t=${Date.now()}`, { cache: 'no-store' }); if (!res.ok) throw new Error('تعذّرت قراءة التحديث المنشور.')
      const v = await res.json() as { build?: string; at?: string }; setUpd({ build: v.build, at: v.at, approvals: await fetchApprovals(repoName) })
    } catch (e) { setUpd(u => ({ ...u, note: { ok: false, text: e instanceof TypeError ? 'تعذّر الاتصال. هذا يحتاج إنترنت.' : e instanceof Error ? e.message : String(e) } })) }
  }
  const approveUpdate = async (who: string) => {
    if (!upd.build) return
    const next = approveFor(await fetchApprovals(repoName) ?? upd.approvals, upd.build, who)
    try { await publishStopList(repoName, UPDATES_PATH, ghToken(), JSON.stringify(next, null, 1), 'Approve an Aradi update'); setUpd(u => ({ ...u, approvals: next, note: { ok: true, text: who === 'all' ? 'نُشرت الموافقة للجميع. يتاح التحديث عند كل مستخدم خلال دقائق من فتحه التطبيق.' : 'نُشرت الموافقة. يتاح له التحديث خلال دقائق من فتحه التطبيق.' } })); setUpdDevice('') }
    catch (e) { setUpd(u => ({ ...u, note: { ok: false, text: e instanceof Error ? e.message : String(e) } })) }
  }
  const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const [code, setCode] = useState(''); const [term, setTerm] = useState('365'); const [until, setUntil] = useState(addDays(today(), 365))
  const [shown, setShown] = useState<Entry | null>(null); const [copied, setCopied] = useState(false)
  const [token, setToken] = useState(ghToken); const [pub, setPub] = useState<{ ok: boolean; text: string; list?: string } | null>(null)
  if (!auth.isDeveloper) return <p className="muted">هذه الصفحة للمطوّر فقط.</p>
  const store = (next: Entry[]) => { setList(next); try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage blocked */ } }
  const request = code.trim() ? parseRequest(code) : null
  const expiry = term === 'date' ? until : term ? addDays(today(), Number(term)) : undefined
  const now = today()

  if (!auth.devKey) return <>
    <div className="pagehead"><h1>🛡️ لوحة المطوّر</h1></div>
    <Section title="تأكيد الهوية" note="إصدار رموز التفعيل يحتاج كلمة السر في كل جلسة؛ هي لا تُحفظ على الجهاز.">
      <form className="inline wrap" onSubmit={async e => { e.preventDefault(); setBusy(true); setError(''); const ok = await auth.unlock(password).catch(() => false); setBusy(false); if (!ok) setError('كلمة السر غير صحيحة.') }}>
        <input type="password" aria-label="كلمة سر المطوّر" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
        <button className="btn primary" disabled={busy}>{busy ? 'جارٍ التحقق…' : 'فتح اللوحة'}</button>
      </form>
      {error && <p className="refuse" role="alert">{error}</p>}
    </Section>
  </>

  const repo = registryRepo()
  /** Sign the current stop list and put it where every copy of the app looks for it. */
  const publish = async (next: Entry[]) => {
    const text = await signList(auth.devKey!, { issued: new Date().toISOString(), revoked: next.filter(e => e.status).map(e => e.request.device) })
    if (!repo) { setPub({ ok: false, text: 'هذه النسخة بلا مستودع للنشر؛ الإيقاف لا يصل إلى أجهزة المستخدمين.', list: text }); return }
    if (!ghToken()) { setPub({ ok: false, text: 'لم يُنشر: أدخل رمز GitHub في الأسفل ليصل الإيقاف إلى أجهزة المستخدمين.', list: text }); return }
    try { await publishStopList(repo, STOP_LIST_PATH, ghToken(), text); setPub({ ok: true, text: 'نُشرت القائمة. يسري التغيير على جهاز المستخدم خلال دقائق من فتحه التطبيق وهو متصل.' }) }
    catch (e) { setPub({ ok: false, text: 'لم يُنشر: ' + (e instanceof Error ? e.message : String(e)), list: text }) }
  }
  const setStatus = (e: Entry, status: Entry['status']) => { const next = list.map(x => (x === e ? { ...x, status } : x)); store(next); void publish(next) }
  const approve = async (req: RequestInfo, expires: string | undefined) => {
    const entry: Entry = { request: req, approved: now, expires, code: await issue(auth.devKey!, { device: req.device, name: req.name, issued: now, expires }) }
    const had = list.find(e => e.request.device === req.device)?.status
    const next = [entry, ...list.filter(e => e.request.device !== req.device)]
    store(next); setShown(entry); setCode('')
    // Approving again a device that was stopped lifts the stop.
    if (had) void publish(next)
  }
  const users = list.filter(e => e.status !== 'deleted')
  const csv = () => '\ufeff' + [['الاسم', 'جهة العمل', 'الهاتف', 'تاريخ الطلب', 'تاريخ الموافقة', 'ينتهي', 'الحالة'], ...users.map(e => [e.request.name, e.request.office, e.request.phone, e.request.date, e.approved, e.expires ?? 'بلا انتهاء', e.status === 'suspended' ? 'موقوف' : 'فعّال'])]
    .map(r => r.map(c => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n')

  return <>
    <div className="pagehead"><h1>🛡️ لوحة المطوّر</h1><span className="muted">{users.filter(e => !e.status).length} مستخدم فعّال{users.some(e => e.status) ? `، ${users.filter(e => e.status).length} موقوف` : ''}</span></div>

    <Section title="طلب تسجيل جديد" note="الصق رمز الطلب الذي أرسله المستخدم، راجع بياناته، ثم وافق ليصدر له رمز تفعيل ترسله إليه.">
      <textarea className="codebox" dir="ltr" rows={3} aria-label="رمز الطلب" placeholder="ARADI-REQ-…" value={code} onChange={e => setCode(e.target.value)} />
      {code.trim() && !request && <p className="refuse" role="alert">رمز الطلب غير صالح أو ناقص. تأكد من نسخه كاملاً.</p>}
      {request && <>
        <table className="kv"><tbody>
          <tr><th>الاسم</th><td>{request.name}</td></tr><tr><th>جهة العمل</th><td>{request.office || '—'}</td></tr>
          <tr><th>الهاتف</th><td dir="ltr">{request.phone || '—'}</td></tr><tr><th>تاريخ الطلب</th><td>{request.date}</td></tr>
        </tbody></table>
        {list.some(e => e.request.device === request.device) && <p className="todo">هذا الجهاز في قائمتك من قبل{list.find(e => e.request.device === request.device)?.status ? ' وهو موقوف أو محذوف؛ الموافقة الآن ترفع الإيقاف عنه' : ''}؛ الموافقة تُصدر رمزاً جديداً يحل محل السابق.</p>}
        <div className="form">
          <Field label="مدة التفعيل"><select value={term} onChange={e => setTerm(e.target.value)}>{TERMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          {term === 'date' && <Field label="ينتهي في"><input type="date" min={now} value={until} onChange={e => setUntil(e.target.value)} /></Field>}
        </div>
        <div className="inline wrap"><button className="btn primary" disabled={term === 'date' && !until} onClick={() => approve(request, expiry)}>✅ وافق وأصدر رمز التفعيل</button><button className="btn" onClick={() => setCode('')}>رفض وتجاهل</button></div>
      </>}
    </Section>

    {shown && <Section title={`رمز التفعيل لـ ${shown.request.name}`} note="أرسله إليه كما هو. يعمل على جهازه ومتصفحه فقط.">
      <textarea className="codebox" readOnly dir="ltr" rows={4} aria-label="رمز التفعيل الصادر" value={shown.code} onFocus={e => e.target.select()} />
      <div className="inline wrap"><button className="btn primary" onClick={() => { navigator.clipboard?.writeText(shown.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => {}) }}>{copied ? 'نُسخ ✓' : 'نسخ الرمز'}</button><button className="btn" onClick={() => setShown(null)}>إخفاء</button></div>
    </Section>}

    <Section title="المستخدمون الموافَق عليهم" actions={users.length > 0 && <button className="btn small" onClick={() => download(`aradi-users-${now}.csv`, csv(), 'text/csv;charset=utf-8')}>تصدير CSV</button>}
      note="أوقف أي مستخدم أو احذفه في أي وقت. الإيقاف يُرفع بـ«أعد التفعيل»؛ الحذف نهائي ولا يعود إلا بطلب تسجيل جديد توافق عليه.">
      {!users.length && <p className="muted">لم توافق على أحد بعد.</p>}
      {pub && <div className={pub.ok ? 'note' : 'refuse'} role="status">{pub.text}{pub.list && <details><summary>القائمة الموقّعة (للنشر اليدوي)</summary><textarea className="codebox" readOnly dir="ltr" rows={3} aria-label="القائمة الموقّعة" value={pub.list} onFocus={e => e.target.select()} /><small>ضعها كما هي في الملف <code dir="ltr">{STOP_LIST_PATH}</code> في الفرع الرئيسي للمستودع.</small></details>}</div>}
      <div className="scroll"><table className="shares"><thead><tr><th>الاسم</th><th>جهة العمل</th><th>الهاتف</th><th>وافقت في</th><th>ينتهي</th><th>الحالة</th><th></th></tr></thead><tbody>
        {users.map(e => { const expired = !!e.expires && e.expires < now; return <tr key={e.request.device} className={expired || e.status ? 'gone' : ''}>
          <td>{e.request.name}</td><td>{e.request.office || '—'}</td><td dir="ltr">{e.request.phone || '—'}</td><td>{e.approved}</td>
          <td>{e.expires ? <span className={'tag ' + (expired ? 'bad' : 'ok')}>{expired ? 'انتهى ' : ''}{e.expires}</span> : <span className="tag">بلا انتهاء</span>}</td>
          <td>{e.status === 'suspended' ? <span className="tag bad">موقوف</span> : <span className="tag ok">فعّال</span>}</td>
          <td className="rowact">
            {e.status === 'suspended'
              ? <button className="btn small primary" onClick={() => setStatus(e, undefined)}>أعد التفعيل</button>
              : <button className="btn small" onClick={() => { if (confirm(`إيقاف ${e.request.name} عن استعمال التطبيق؟ يمكنك إعادة تفعيله لاحقاً.`)) setStatus(e, 'suspended') }}>⏸ أوقف</button>}
            <button className="btn small" onClick={() => setShown(e)}>الرمز</button>
            <button className="btn small" onClick={() => approve(e.request, addDays(now, 365))}>جدّد سنة</button>
            <button className="btn small danger" onClick={() => { if (confirm(`حذف ${e.request.name} نهائياً؟ يتوقف التطبيق عنده ولا يعود إلا بطلب تسجيل جديد توافق عليه.`)) setStatus(e, 'deleted') }}>🗑 احذف</button>
          </td>
        </tr> })}
      </tbody></table></div>
    </Section>

    <Section title="الموافقة على تحديث المستخدمين" note={`من يظهر له «صدر تحديث» يضغط «اطلب التحديث» فيصلك طلبه (بريداً عبر صندوق الاقتراحات إن أعددته، أو برسالة واتساب منه) وفيه معرّف جهازه. وافق له هنا فيتاح له التنزيل خلال دقائق؛ وإن لم تُجب أتيح له تلقائياً بعد ${AUTO_AFTER_HOURS} ساعة من طلبه.`}>
      {!repo ? <p className="refuse">هذه النسخة لم تُبنَ بمستودع للنشر.</p> : <>
        <div className="inline wrap"><button className="btn" onClick={loadUpdates}>اعرض التحديث المنشور</button>
          {upd.build && <span className="muted">التحديث المنشور: <code dir="ltr">{upd.build}</code>{upd.at ? ` (${upd.at.slice(0, 10)})` : ''} — {upd.approvals && upd.approvals.build === upd.build ? (upd.approvals.all ? 'موافَق عليه للجميع' : `موافَق عليه لـ ${upd.approvals.devices.length} جهاز`) : 'لم توافق عليه لأحد بعد'}</span>}</div>
        {upd.build && <>
          <div className="form">
            <label className="field wide"><span>المستخدم</span><select value={updDevice} onChange={e => setUpdDevice(e.target.value)}><option value="">— اختر من المستخدمين أو الصق المعرّف —</option>{users.map(e => <option key={e.request.device} value={e.request.device}>{e.request.name}{upd.approvals && upd.approvals.build === upd.build && upd.approvals.devices.includes(e.request.device) ? ' ✓' : ''}</option>)}</select></label>
            <label className="field wide"><span>أو معرّف الجهاز من الطلب</span><input dir="ltr" value={updDevice} onChange={e => setUpdDevice(e.target.value.trim())} /></label>
          </div>
          <div className="inline wrap"><button className="btn primary" disabled={!updDevice || !token.trim()} onClick={() => approveUpdate(updDevice)}>وافق لهذا المستخدم</button>
            <button className="btn" disabled={!token.trim()} onClick={() => { if (confirm('السماح لجميع المستخدمين بتنزيل هذا التحديث الآن؟')) approveUpdate('all') }}>وافق للجميع</button>
            {!token.trim() && <span className="muted">أدخل رمز GitHub في القسم التالي أولاً.</span>}</div>
        </>}
        {upd.note && <p className={upd.note.ok ? 'note' : 'refuse'} role="status">{upd.note.text}</p>}
      </>}
    </Section>

    <Section title="وصول الإيقاف إلى أجهزة المستخدمين" note="التطبيق عند المستخدم يسأل عند كل فتح عن قائمة الموقوفين التي تنشرها أنت موقّعةً بكلمة سرك. لتُنشر تلقائياً من هذه اللوحة يلزم رمز GitHub يملك صلاحية الكتابة على مستودعك.">
      {!repo ? <p className="refuse">هذه النسخة لم تُبنَ بمستودع للنشر، فالإيقاف والحذف يُسجَّلان عندك فقط ولا يصلان إلى أجهزة المستخدمين.</p> : <>
        <div className="form">
          <label className="field wide"><span>رمز GitHub (يُحفظ على جهازك هذا فقط)</span><input type="password" dir="ltr" autoComplete="off" placeholder="github_pat_…" value={token} onChange={ev => { setToken(ev.target.value); setGhToken(ev.target.value) }} /></label>
        </div>
        <div className="inline wrap"><button className="btn" disabled={!token.trim()} onClick={() => publish(list)}>انشر القائمة الآن</button>
          <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">إنشاء رمز ↗</a></div>
        <ul className="plain">
          <li>عند إنشاء الرمز: اختر <b>Only select repositories</b> ثم <code dir="ltr">{repo}</code>، وتحت <b>Repository permissions</b> اجعل <b>Contents</b> على <b>Read and write</b>.</li>
          <li>الجهاز المتصل بالإنترنت يتوقف خلال دقائق من فتحه التطبيق. الجهاز غير المتصل يبقى يعمل حتى يتصل، وبعد 14 يوماً بلا اتصال يطلب التطبيق الاتصال قبل أن يفتح.</li>
          <li>من يعدّل ملف التطبيق نفسه يستطيع تجاوز هذا؛ هو يمنع المستخدم العادي.</li>
        </ul>
      </>}
    </Section>

    <Section title="توزيع التطبيق">
      <p className="muted">مفتاح التحقق العلني لنسختك (ليس سراً). يلزم لبناء التطبيق كرابط أو كتطبيق أندرويد وكمبيوتر باسمك:</p>
      <textarea className="codebox" readOnly dir="ltr" rows={3} aria-label="مفتاح التحقق العلني" value={JSON.stringify({ pub: devPub(), name: devName() })} onFocus={e => e.target.select()} />
      <ul className="plain">
        <li>وزّع هذا الملف نفسه الذي تفتحه الآن. من يفتحه يرى شاشة التسجيل ولا يدخل إلا برمز تفعيل منك.</li>
        <li>الرمز مربوط بجهاز المستخدم ومتصفحه. إن غيّر جهازه أو مسح بيانات المتصفح يرسل لك رمز طلب جديداً.</li>
        <li>بعد التفعيل يختار المستخدم كلمة سر يدخل بها في كل مرة على جهازه. إن نسيها يرسل لك طلب تسجيل جديداً.</li>
      </ul>
    </Section>
  </>
}
