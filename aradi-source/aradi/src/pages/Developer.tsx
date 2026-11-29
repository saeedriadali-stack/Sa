import { useState } from 'react'
import { devName, devPub, useAuth } from '../auth'
import { addDays, today } from '../lib/archive'
import { issue, parseRequest, type RequestInfo } from '../lib/license'
import { Field, Section, download } from '../ui'

interface Entry { request: RequestInfo; approved: string; expires?: string; code: string }
const KEY = 'aradi-dev-registry-v1'
const loadRegistry = (): Entry[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const TERMS: [string, string][] = [['365', 'سنة'], ['180', 'ستة أشهر'], ['30', 'شهر'], ['', 'بلا انتهاء'], ['date', 'تاريخ أحدده']]

export default function Developer() {
  const auth = useAuth()
  const [list, setList] = useState<Entry[]>(loadRegistry)
  const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const [code, setCode] = useState(''); const [term, setTerm] = useState('365'); const [until, setUntil] = useState(addDays(today(), 365))
  const [shown, setShown] = useState<Entry | null>(null); const [copied, setCopied] = useState(false)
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

  const approve = async (req: RequestInfo, expires: string | undefined) => {
    const entry: Entry = { request: req, approved: now, expires, code: await issue(auth.devKey!, { device: req.device, name: req.name, issued: now, expires }) }
    store([entry, ...list.filter(e => e.request.device !== req.device)]); setShown(entry); setCode('')
  }
  const csv = () => '﻿' + [['الاسم', 'جهة العمل', 'الهاتف', 'تاريخ الطلب', 'تاريخ الموافقة', 'ينتهي'], ...list.map(e => [e.request.name, e.request.office, e.request.phone, e.request.date, e.approved, e.expires ?? 'بلا انتهاء'])]
    .map(r => r.map(c => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n')

  return <>
    <div className="pagehead"><h1>🛡️ لوحة المطوّر</h1><span className="muted">{list.length} مستخدم موافَق عليه</span></div>

    <Section title="طلب تسجيل جديد" note="الصق رمز الطلب الذي أرسله المستخدم، راجع بياناته، ثم وافق ليصدر له رمز تفعيل ترسله إليه.">
      <textarea className="codebox" dir="ltr" rows={3} aria-label="رمز الطلب" placeholder="ARADI-REQ-…" value={code} onChange={e => setCode(e.target.value)} />
      {code.trim() && !request && <p className="refuse" role="alert">رمز الطلب غير صالح أو ناقص. تأكد من نسخه كاملاً.</p>}
      {request && <>
        <table className="kv"><tbody>
          <tr><th>الاسم</th><td>{request.name}</td></tr><tr><th>جهة العمل</th><td>{request.office || '—'}</td></tr>
          <tr><th>الهاتف</th><td dir="ltr">{request.phone || '—'}</td></tr><tr><th>تاريخ الطلب</th><td>{request.date}</td></tr>
        </tbody></table>
        {list.some(e => e.request.device === request.device) && <p className="todo">هذا الجهاز موافَق عليه من قبل؛ الموافقة الآن تُصدر رمزاً جديداً يحل محل السابق في قائمتك.</p>}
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

    <Section title="المستخدمون الموافَق عليهم" actions={list.length > 0 && <button className="btn small" onClick={() => download(`aradi-users-${now}.csv`, csv(), 'text/csv;charset=utf-8')}>تصدير CSV</button>}
      note="القائمة محفوظة على جهازك هذا فقط. إلغاء تفعيل صدر غير ممكن بلا إنترنت: الرمز يبقى صالحاً حتى تاريخ انتهائه، فاختر مدداً محدودة.">
      {!list.length && <p className="muted">لم توافق على أحد بعد.</p>}
      <div className="scroll"><table className="shares"><thead><tr><th>الاسم</th><th>جهة العمل</th><th>الهاتف</th><th>وافقت في</th><th>ينتهي</th><th></th></tr></thead><tbody>
        {list.map(e => { const expired = !!e.expires && e.expires < now; return <tr key={e.request.device} className={expired ? 'gone' : ''}>
          <td>{e.request.name}</td><td>{e.request.office || '—'}</td><td dir="ltr">{e.request.phone || '—'}</td><td>{e.approved}</td>
          <td>{e.expires ? <span className={'tag ' + (expired ? 'bad' : 'ok')}>{expired ? 'انتهى ' : ''}{e.expires}</span> : <span className="tag">بلا انتهاء</span>}</td>
          <td className="rowact">
            <button className="btn small" onClick={() => setShown(e)}>الرمز</button>
            <button className="btn small" onClick={() => approve(e.request, addDays(now, 365))}>جدّد سنة</button>
            <button className="btn small danger" aria-label={`حذف ${e.request.name} من القائمة`} onClick={() => { if (confirm('حذفه من قائمتك لا يوقف تفعيله عنده. متابعة؟')) store(list.filter(x => x !== e)) }}>✕</button>
          </td>
        </tr> })}
      </tbody></table></div>
    </Section>

    <Section title="توزيع التطبيق">
      <p className="muted">مفتاح التحقق العلني لنسختك (ليس سراً). يلزم لبناء التطبيق كرابط أو كتطبيق أندرويد وكمبيوتر باسمك:</p>
      <textarea className="codebox" readOnly dir="ltr" rows={3} aria-label="مفتاح التحقق العلني" value={JSON.stringify({ pub: devPub(), name: devName() })} onFocus={e => e.target.select()} />
      <ul className="plain">
        <li>وزّع هذا الملف نفسه الذي تفتحه الآن. من يفتحه يرى شاشة التسجيل ولا يدخل إلا برمز تفعيل منك.</li>
        <li>الرمز مربوط بجهاز المستخدم ومتصفحه. إن غيّر جهازه أو مسح بيانات المتصفح يرسل لك رمز طلب جديداً.</li>
        <li>هذه الحماية تمنع المستخدم العادي. من يملك خبرة تقنية ويعدّل الملف نفسه يستطيع تجاوزها؛ المنع القاطع يحتاج خادماً على الإنترنت.</li>
      </ul>
    </Section>
  </>
}
