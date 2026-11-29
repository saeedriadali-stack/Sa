import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { today } from './lib/archive'
import { checkActivation, deriveDevKey, issue, makeRequest, type DevKey, type Grant, type RequestInfo } from './lib/license'
import { uid } from './lib/store'
import { download } from './ui'

const KEY = 'aradi-auth-v1'
interface Saved { device: string; request?: RequestInfo; code?: string }
const meta = (name: string) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content')?.trim() ?? ''
export const devPub = () => meta('aradi-dev-key')
export const devName = () => meta('aradi-dev-name')
/** Where users send their request code; an email address when the developer chose to publish one. */
export const devContact = () => { const c = meta('aradi-dev-contact'); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) ? c : '' }

function load(): Saved {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s && typeof s.device === 'string') return s } catch { /* fall through to a fresh device */ }
  const fresh = { device: uid() + uid() }; save(fresh); return fresh
}
function save(s: Saved) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage blocked: registration will not persist */ } }

interface Auth { grant: Grant; isDeveloper: boolean; device: string; devKey: DevKey | null; unlock(password: string): Promise<boolean>; signOut(): void }
const Ctx = createContext<Auth>(null!)
export const useAuth = () => useContext(Ctx)

/** The developer's own copy of the app, with their public key baked in, ready to hand out. */
function bakedHtml(pub: string, name: string): string {
  const root = document.documentElement.cloneNode(true) as HTMLElement
  root.querySelector('#root')!.innerHTML = ''
  root.querySelector('meta[name="aradi-dev-key"]')!.setAttribute('content', pub)
  root.querySelector('meta[name="aradi-dev-name"]')!.setAttribute('content', name)
  return '<!doctype html>\n' + root.outerHTML
}

export function Gate({ children }: { children: ReactNode }) {
  const pub = devPub()
  const [saved, setSaved] = useState<Saved>(load)
  const [state, setState] = useState<{ grant?: Grant; reason?: string; checking: boolean }>({ checking: !!pub })
  const [devKey, setDevKey] = useState<DevKey | null>(null)
  const put = (s: Saved) => { save(s); setSaved(s) }

  useEffect(() => {
    if (!pub) return
    if (!saved.code) { setState({ checking: false }); return }
    let live = true
    checkActivation(pub, saved.code, saved.device, today()).then(r => { if (live) setState(r.ok ? { grant: r.grant, checking: false } : { reason: r.reason, checking: false }) })
    return () => { live = false }
  }, [pub, saved.code, saved.device])

  if (!pub) return <DevSetup />
  if (state.checking) return <Shell><p className="muted">جارٍ التحقق من التفعيل…</p></Shell>
  const unlock = async (password: string) => {
    const key = await deriveDevKey(password)
    if (key.pub !== pub) return false
    setDevKey(key)
    // The developer's own device is activated the same way as anyone's: by a code only the password can sign.
    put({ ...saved, code: await issue(key, { device: saved.device, name: devName() || 'المطوّر', issued: today(), role: 'developer' }) })
    return true
  }
  if (!state.grant) return <Welcome saved={saved} put={put} reason={state.reason} unlock={unlock} />
  const signOut = () => { setDevKey(null); put({ device: saved.device, request: saved.request }) }
  return <Ctx.Provider value={{ grant: state.grant, isDeveloper: state.grant.role === 'developer', device: saved.device, devKey, unlock, signOut }}>{children}</Ctx.Provider>
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="gate"><div className="gatecard">
    <div className="gatebrand"><span aria-hidden>◱</span> أراضي</div>
    {children}
  </div></div>
}

function Welcome({ saved, put, reason, unlock }: { saved: Saved; put(s: Saved): void; reason?: string; unlock(p: string): Promise<boolean> }) {
  const [tab, setTab] = useState<'user' | 'dev'>('user')
  const [form, setForm] = useState({ name: saved.request?.name ?? '', office: saved.request?.office ?? '', phone: saved.request?.phone ?? '' })
  const [code, setCode] = useState('')
  const [error, setError] = useState(reason ?? '')
  const [copied, setCopied] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const request = saved.request ? makeRequest(saved.request) : ''
  const register = (e: React.FormEvent) => { e.preventDefault(); if (!form.name.trim()) return; put({ device: saved.device, request: { ...form, name: form.name.trim(), device: saved.device, date: today() } }); setError('') }
  const activate = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    const r = await checkActivation(devPub(), code, saved.device, today())
    setBusy(false)
    if (r.ok) put({ ...saved, code: code.trim() }); else setError(r.reason)
  }
  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    const ok = await unlock(password).catch(() => false)
    setBusy(false); if (!ok) setError('كلمة السر غير صحيحة.')
  }
  return <Shell>
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={tab === 'user'} className={tab === 'user' ? 'on' : ''} onClick={() => { setTab('user'); setError(reason ?? '') }}>تسجيل مستخدم</button>
      <button role="tab" aria-selected={tab === 'dev'} className={tab === 'dev' ? 'on' : ''} onClick={() => { setTab('dev'); setError('') }}>دخول المطوّر</button>
    </div>
    {error && <p className="refuse" role="alert">{error}</p>}
    {tab === 'dev' ? <form onSubmit={login} className="gateform">
      <p className="muted">للمطوّر{devName() ? ` (${devName()})` : ''} فقط.</p>
      <label className="field"><span>كلمة سر المطوّر</span><input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
      <button className="btn primary" disabled={busy}>{busy ? 'جارٍ التحقق…' : 'دخول'}</button>
    </form> : !saved.request ? <form onSubmit={register} className="gateform">
      <p className="muted">استعمال التطبيق يحتاج تسجيلاً يوافق عليه المطوّر{devName() ? ` (${devName()})` : ''}.</p>
      <label className="field"><span>الاسم الكامل</span><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></label>
      <label className="field"><span>جهة العمل</span><input value={form.office} onChange={e => setForm({ ...form, office: e.target.value })} /></label>
      <label className="field"><span>رقم الهاتف</span><input type="tel" dir="ltr" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
      <button className="btn primary">تسجيل</button>
    </form> : <div className="gateform">
      <p><b>١.</b> أرسل رمز الطلب هذا إلى المطوّر{devName() ? ` (${devName()})` : ''}{devContact() ? <> على <span dir="ltr">{devContact()}</span></> : ''}:</p>
      <textarea className="codebox" readOnly dir="ltr" rows={4} aria-label="رمز الطلب" value={request} onFocus={e => e.target.select()} />
      <div className="inline wrap">
        <button type="button" className="btn" onClick={() => { navigator.clipboard?.writeText(request).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => {}) }}>{copied ? 'نُسخ ✓' : 'نسخ الرمز'}</button>
        {devContact() && <a className="btn" href={`mailto:${devContact()}?subject=${encodeURIComponent('طلب تسجيل في تطبيق أراضي — ' + saved.request.name)}&body=${encodeURIComponent(request)}`}>✉️ أرسله بالبريد</a>}
        <button type="button" className="btn small" onClick={() => put({ device: saved.device })}>تعديل بياناتي</button>
      </div>
      <form onSubmit={activate}>
        <p><b>٢.</b> بعد موافقته يرسل لك رمز تفعيل. الصقه هنا:</p>
        <textarea className="codebox" dir="ltr" rows={4} aria-label="رمز التفعيل" value={code} onChange={e => setCode(e.target.value)} placeholder="ARADI-ACT-…" required />
        <button className="btn primary" disabled={busy}>{busy ? 'جارٍ التحقق…' : 'تفعيل'}</button>
      </form>
    </div>}
  </Shell>
}

/** Shown only in the blank master file: the developer picks a password and gets their own distributable copy. */
function DevSetup() {
  const [name, setName] = useState(''); const [p1, setP1] = useState(''); const [p2, setP2] = useState('')
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false)
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    if (p1.length < 10) { setError('كلمة السر قصيرة: عشرة أحرف على الأقل.'); return }
    if (p1 !== p2) { setError('كلمتا السر غير متطابقتين.'); return }
    setBusy(true)
    try { const key = await deriveDevKey(p1); download('أراضي.html', bakedHtml(key.pub, name.trim()), 'text/html;charset=utf-8'); setDone(true) }
    catch (err) { setError('تعذّر إنشاء النسخة: ' + (err instanceof Error ? err.message : String(err))) }
    finally { setBusy(false) }
  }
  return <Shell>
    <h1>إنشاء حساب المطوّر</h1>
    {done ? <div className="gateform">
      <p className="note">نُزّل ملف «أراضي.html» الخاص بك.</p>
      <p>افتح الملف الذي نُزّل الآن، واختر «دخول المطوّر» وأدخل كلمة السر. ذلك الملف هو الذي تستعمله وتوزّعه؛ هذا الملف الفارغ احتفظ به لنفسك ولا توزّعه.</p>
    </div> : <form onSubmit={create} className="gateform">
      <p className="muted">هذه النسخة الأصلية بلا مطوّر. اختر كلمة سر، فيُنشأ لك ملف تطبيق خاص بك لا يعمل عند أحد إلا بموافقتك.</p>
      <label className="field"><span>اسمك كما يظهر للمستخدمين</span><input value={name} onChange={e => setName(e.target.value)} required /></label>
      <label className="field"><span>كلمة سر المطوّر</span><input type="password" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} required /></label>
      <label className="field"><span>أعد كتابتها</span><input type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} required /></label>
      {error && <p className="refuse" role="alert">{error}</p>}
      <p className="todo">احفظ كلمة السر في مكان آمن. لا يمكن استرجاعها، وبدونها لا تستطيع الموافقة على مستخدمين جدد.</p>
      <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الإنشاء…' : 'أنشئ نسختي'}</button>
    </form>}
  </Shell>
}
