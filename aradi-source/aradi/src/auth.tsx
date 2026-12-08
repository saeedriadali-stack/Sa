import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { biometricAsked, biometricAvailable, biometricOn, biometricVerify, markBiometricAsked, setBiometric } from './lib/biometric'
import { today } from './lib/archive'
import { OFFLINE_DAYS, checkActivation, checkPass, deriveDevKey, issue, makePass, makeRequest, mergeList, standing, verifyList, type DevKey, type Grant, type PassHash, type RequestInfo, type RevocationState } from './lib/license'
import { uid } from './lib/store'
import { canEnter, checkMember, loadTeam, logged, patchMember, saveTeam, type Area, type Level, type Member } from './lib/team'
import { download } from './ui'

const KEY = 'aradi-auth-v1'
interface Saved { device: string; request?: RequestInfo; code?: string; pass?: PassHash; activatedAt?: string }
const meta = (name: string) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content')?.trim() ?? ''
export const devPub = () => meta('aradi-dev-key')
export const devName = () => meta('aradi-dev-name')
/** "owner/repo" where the developer publishes the signed stop list; empty when this copy has none. */
export const registryRepo = () => { const r = meta('aradi-registry'); return /^[\w.-]+\/[\w.-]+$/.test(r) ? r : '' }
export const STOP_LIST_PATH = 'aradi-users/revoked.txt'
/** The developer's inbox for users' suggestions (their own Google Apps Script); empty when this copy has none. */
export const inboxUrl = () => { const u = meta('aradi-inbox'); return /^https:\/\//.test(u) ? u : '' }

const REV = 'aradi-revocation-v1'
const loadRev = (): RevocationState | null => { try { const v = JSON.parse(localStorage.getItem(REV) ?? 'null'); return v && Array.isArray(v.revoked) ? v : null } catch { return null } }
/** Ask the developer's published list whether this device was stopped. Offline or unreachable keeps what was last known. */
async function refreshStopList(pub: string): Promise<RevocationState | null> {
  const repo = registryRepo(); if (!repo) return null
  const prev = loadRev()
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 6000)
    const res = await fetch(`https://raw.githubusercontent.com/${repo}/main/${STOP_LIST_PATH}?t=${Date.now()}`, { cache: 'no-store', signal: ctl.signal }); clearTimeout(timer)
    // No file yet means nobody was ever stopped; any other failure tells us nothing.
    if (res.status !== 404 && !res.ok) return prev
    const next = mergeList(prev, res.status === 404 ? null : await verifyList(pub, await res.text()), new Date().toISOString())
    try { localStorage.setItem(REV, JSON.stringify(next)) } catch { /* storage blocked */ }
    return next
  } catch { return prev }
}
const UNLOCKED = 'aradi-unlocked'
const isUnlocked = (device: string) => { try { return sessionStorage.getItem(UNLOCKED) === device } catch { return false } }
const setUnlocked = (device: string) => { try { if (device) sessionStorage.setItem(UNLOCKED, device); else sessionStorage.removeItem(UNLOCKED) } catch { /* storage blocked */ } }
/** Which employee of the office is in, for this browser session; empty for the account's manager. */
const MEMBER = 'aradi-member'
const sessionMember = () => { try { return sessionStorage.getItem(MEMBER) ?? '' } catch { return '' } }
const setSessionMember = (id: string) => { try { if (id) sessionStorage.setItem(MEMBER, id); else sessionStorage.removeItem(MEMBER) } catch { /* storage blocked */ } }
/** Who came in last on this device, so the entry screen opens on their name. */
const LAST_WHO = 'aradi-last-who'
/** Where users send their request code; an email address when the developer chose to publish one. */
/** The developer's WhatsApp number, digits with the country code; empty when this copy has none. */
export const devWhatsapp = () => { const n = meta('aradi-dev-whatsapp'); return /^\d{8,15}$/.test(n) ? n : '' }
const waShown = () => devWhatsapp().replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/, '+$1 $2 $3 $4')
export const devContact = () => { const c = meta('aradi-dev-contact'); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) ? c : '' }

function load(): Saved {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s && typeof s.device === 'string') return s } catch { /* fall through to a fresh device */ }
  const fresh = { device: uid() + uid() }; save(fresh); return fresh
}
function save(s: Saved) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage blocked: registration will not persist */ } }

interface Auth {
  grant: Grant; isDeveloper: boolean; device: string; devKey: DevKey | null; unlock(password: string): Promise<boolean>; signOut(): void; lock(): void; profile: { office?: string; phone?: string }
  /** The employee who is in, or null when it is the account's manager. */
  member: Member | null
  /** What the person who is in may do with a part of the work; the manager may do everything. */
  level(area: Area): Level
}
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
  const [rev, setRev] = useState<{ state: RevocationState | null; done: boolean }>({ state: loadRev(), done: !registryRepo() })
  const [devKey, setDevKey] = useState<DevKey | null>(null)
  const [unlocked, setOpen] = useState(() => isUnlocked(saved.device))
  const [memberId, setMemberId] = useState(sessionMember)
  const put = (s: Saved) => { save(s); setSaved(s) }
  // An employee always starts from the home page, not from whatever page the last person left open.
  const enter = (id: string) => { if (id) location.hash = '#/'; setSessionMember(id); setMemberId(id); try { localStorage.setItem(LAST_WHO, id) } catch { /* storage blocked */ } setUnlocked(saved.device); setOpen(true) }
  const open = () => enter('')

  useEffect(() => {
    if (!pub) return
    if (!saved.code) { setState({ checking: false }); return }
    let live = true
    checkActivation(pub, saved.code, saved.device, today()).then(r => { if (live) setState(r.ok ? { grant: r.grant, checking: false } : { reason: r.reason, checking: false }) })
    return () => { live = false }
  }, [pub, saved.code, saved.device])
  const recheck = () => { setRev(r => ({ ...r, done: false })); refreshStopList(pub).then(state => setRev({ state, done: true })) }
  useEffect(() => { if (pub && registryRepo()) recheck() }, [pub]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!pub) return <DevSetup />
  if (state.checking) return <Shell><p className="muted">جارٍ التحقق من التفعيل…</p></Shell>
  const unlock = async (password: string) => {
    const key = await deriveDevKey(password)
    if (key.pub !== pub) return false
    setDevKey(key)
    // The developer's own device is activated the same way as anyone's: by a code only the password can sign.
    put({ ...saved, code: await issue(key, { device: saved.device, name: devName() || 'المطوّر', issued: today(), role: 'developer' }) })
    open()
    return true
  }
  if (!state.grant) return <Welcome saved={saved} put={put} reason={state.reason} unlock={unlock} />
  const grant = state.grant
  const isDeveloper = grant.role === 'developer'
  const signOut = () => { setDevKey(null); setUnlocked(''); setSessionMember(''); setMemberId(''); setOpen(false); put({ device: saved.device, request: saved.request }) }
  const lock = () => { setDevKey(null); setUnlocked(''); setSessionMember(''); setMemberId(''); setOpen(false) }
  /** A forgotten password cannot be reset on the device: it becomes a new device that the developer must approve again. */
  const forgot = () => { setUnlocked(''); setOpen(false); put({ device: uid() + uid(), request: saved.request ? { ...saved.request, device: '' } : undefined }) }

  if (!isDeveloper && registryRepo()) {
    if (!rev.done) return <Shell><p className="muted">جارٍ التحقق من صلاحية الحساب…</p></Shell>
    const st = standing(rev.state, saved.device, today(), saved.activatedAt ?? state.grant.issued)
    if (st === 'revoked') return <Shell><h1>الحساب موقوف</h1><p className="refuse" role="alert">أوقف المطوّر{devName() ? ` (${devName()})` : ''} استعمال هذا الحساب على هذا الجهاز.</p><p className="muted">بياناتك ما زالت محفوظة على الجهاز. راجع المطوّر لإعادة التفعيل، ثم اضغط «أعد التحقق».</p><button className="btn primary" onClick={recheck}>أعد التحقق</button></Shell>
    if (st === 'stale') return <Shell><h1>يلزم اتصال بالإنترنت</h1><p className="todo">مرّ أكثر من {OFFLINE_DAYS} يوماً دون التحقق من صلاحية الحساب. اتصل بالإنترنت مرة واحدة ثم اضغط «أعد التحقق».</p><button className="btn primary" onClick={recheck}>أعد التحقق</button></Shell>
  }
  const team = loadTeam()
  const member = memberId ? team.members.find(m => m.id === memberId) : undefined
  // An employee who was removed or stopped while in is out at once.
  const inside = unlocked && (!memberId || canEnter(member))
  if (!inside) {
    const manager = (top?: ReactNode) => isDeveloper
      ? <Unlock top={top} title="دخول المطوّر" label="كلمة سر المطوّر" check={unlock} onForgot={undefined} />
      : !saved.pass
        ? <SetPassword name={grant.name} onSet={async pw => { put({ ...saved, pass: await makePass(pw), activatedAt: saved.activatedAt ?? new Date().toISOString() }); open() }} />
        : <Unlock top={top} title={`مرحباً ${grant.name}`} label="كلمة السر" check={async (pw, hold) => { const ok = await checkPass(pw, saved.pass!); if (ok && !hold) open(); return ok }} onForgot={forgot} onBiometric={open} />
    const staff = team.members.filter(canEnter)
    // Employees appear only once the manager has a password of their own to come in with.
    if (!staff.length || (!isDeveloper && !saved.pass)) return manager()
    return <TeamUnlock managerName={grant.name} staff={staff} manager={manager} onStaff={async (id, pw) => {
      const now = loadTeam(); const m = now.members.find(x => x.id === id)
      if (!(await checkMember(m, pw))) return false
      const at = new Date().toISOString()
      saveTeam(logged(patchMember(now, id, { lastIn: at }), m!.name, 'in', at)); enter(id); return true
    }} />
  }
  const level = (area: Area): Level => member ? member.perms[area] ?? 'none' : 'edit'
  return <Ctx.Provider value={{ grant: state.grant, isDeveloper, device: saved.device, devKey, unlock, signOut, lock, profile: { office: saved.request?.office || undefined, phone: saved.request?.phone || undefined }, member: member ?? null, level }}>{children}</Ctx.Provider>
}

/** First entry after the developer's approval: the user picks the password asked for on every later entry. */
function SetPassword({ name, onSet }: { name: string; onSet(pw: string): Promise<void> }) {
  const [p1, setP1] = useState(''); const [p2, setP2] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    if (p1.length < 6) { setError('كلمة السر قصيرة: ستة أحرف على الأقل.'); return }
    if (p1 !== p2) { setError('كلمتا السر غير متطابقتين.'); return }
    setBusy(true); await onSet(p1).catch(err => setError(err instanceof Error ? err.message : String(err))); setBusy(false)
  }
  return <Shell><h1>تم تفعيل حسابك يا {name}</h1>
    <form onSubmit={submit} className="gateform">
      <p className="muted">اختر كلمة سر تدخل بها إلى التطبيق في كل مرة على هذا الجهاز.</p>
      <label className="field"><span>كلمة السر</span><input type="password" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} required /></label>
      <label className="field"><span>أعد كتابتها</span><input type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} required /></label>
      {error && <p className="refuse" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ والدخول'}</button>
    </form></Shell>
}

function Unlock({ title, label, check, onForgot, onBiometric, hint, top }: { title: string; label: string; check(pw: string, hold?: boolean): Promise<boolean>; onForgot?: () => void; onBiometric?: () => void; hint?: string; top?: ReactNode }) {
  const [pw, setPw] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false)
  const [finger, setFinger] = useState(false)
  const byFinger = async () => { if (await biometricVerify()) onBiometric?.(); else setError('لم يتم التحقق بالبصمة. أدخل كلمة السر.') }
  // On a phone where the user chose it, the fingerprint prompt comes up by itself; the password stays as the way in if it fails.
  useEffect(() => { if (!onBiometric) return; let live = true; void biometricAvailable().then(ok => { if (!live || !ok) return; setFinger(true); if (biometricOn()) void byFinger() }); return () => { live = false } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    // Offered once, right after a correct password, so the fingerprint only ever stands in for a password the person knows.
    const offer = !!onBiometric && finger && !biometricOn() && !biometricAsked()
    if (offer) { markBiometricAsked(); if (await check(pw, true).catch(() => false)) { if (confirm('هل تريد الدخول ببصمة الإصبع في المرات القادمة بدل كلمة السر؟ يمكنك تغيير ذلك من الإعدادات.')) setBiometric(true); onBiometric!(); return } setBusy(false); setError('كلمة السر غير صحيحة.'); setPw(''); return }
    const ok = await check(pw).catch(() => false); setBusy(false); if (!ok) { setError('كلمة السر غير صحيحة.'); setPw('') }
  }
  return <Shell>{top}<h1>{title}</h1>
    <form onSubmit={submit} className="gateform">
      <label className="field"><span>{label}</span><input type="password" autoFocus autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} required /></label>
      {error && <p className="refuse" role="alert">{error}</p>}
      {hint && <p className="muted">{hint}</p>}
      <button className="btn primary" disabled={busy}>{busy ? 'جارٍ التحقق…' : 'دخول'}</button>
      {finger && biometricOn() && <button type="button" className="btn" onClick={byFinger}>👆 الدخول بالبصمة</button>}
      {onForgot && <button type="button" className="btn small" onClick={() => { if (confirm('لا يمكن استرجاع كلمة السر. المتابعة تُلغي تفعيل هذا الجهاز وتطلب موافقة المطوّر من جديد؛ بياناتك تبقى محفوظة. متابعة؟')) onForgot() }}>نسيت كلمة السر</button>}
    </form></Shell>
}

/** The entry screen of an office account: pick who is coming in, then that person's own password. */
function TeamUnlock({ managerName, staff, manager, onStaff }: { managerName: string; staff: Member[]; manager(top: ReactNode): ReactNode; onStaff(id: string, pw: string): Promise<boolean> }) {
  const [who, setWho] = useState(() => { try { const w = localStorage.getItem(LAST_WHO) ?? ''; return staff.some(m => m.id === w) ? w : '' } catch { return '' } })
  const pick = <label className="field whopick"><span>من يدخل؟</span><select value={who} onChange={e => setWho(e.target.value)} aria-label="من يدخل؟">
    <option value="">👑 {managerName} — مدير الحساب</option>
    {staff.map(m => <option key={m.id} value={m.id}>👤 {m.name}</option>)}
  </select></label>
  const m = staff.find(x => x.id === who)
  if (!m) return <div key="manager">{manager(pick)}</div>
  return <div key={m.id}><Unlock top={pick} title={`مرحباً ${m.name}`} label="كلمة السر الفرعية" check={pw => onStaff(m.id, pw)} hint="كلمة السر الفرعية يعطيك إياها مدير الحساب، وهو من يغيّرها إن نسيتها." /></div>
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
  const pending = saved.request && saved.request.device === saved.device ? saved.request : undefined
  const request = pending ? makeRequest(pending) : ''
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
    </form> : !pending ? <form onSubmit={register} className="gateform">
      <p className="muted">استعمال التطبيق يحتاج تسجيلاً يوافق عليه المطوّر{devName() ? ` (${devName()})` : ''}{devWhatsapp() ? <>، واتساب <span dir="ltr">{waShown()}</span></> : ''}.</p>
      <label className="field"><span>الاسم الكامل</span><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></label>
      <label className="field"><span>جهة العمل</span><input value={form.office} onChange={e => setForm({ ...form, office: e.target.value })} /></label>
      <label className="field"><span>رقم الهاتف</span><input type="tel" dir="ltr" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
      <button className="btn primary">تسجيل</button>
    </form> : <div className="gateform">
      <p><b>١.</b> أرسل رمز الطلب هذا إلى المطوّر{devName() ? ` (${devName()})` : ''}{devWhatsapp() ? <> على واتساب <b dir="ltr">{waShown()}</b></> : ''}{devContact() ? <> {devWhatsapp() ? 'أو' : 'على'} <span dir="ltr">{devContact()}</span></> : ''}:</p>
      <textarea className="codebox" readOnly dir="ltr" rows={4} aria-label="رمز الطلب" value={request} onFocus={e => e.target.select()} />
      <div className="inline wrap">
        <button type="button" className="btn" onClick={() => { navigator.clipboard?.writeText(request).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => {}) }}>{copied ? 'نُسخ ✓' : 'نسخ الرمز'}</button>
        {devWhatsapp() && <a className="btn primary" target="_blank" rel="noreferrer" href={`https://wa.me/${devWhatsapp()}?text=${encodeURIComponent(`طلب تسجيل في تطبيق أراضي — ${pending.name}\n\n${request}`)}`}>🟢 أرسله بالواتساب</a>}
        {devContact() && <a className="btn" href={`mailto:${devContact()}?subject=${encodeURIComponent('طلب تسجيل في تطبيق أراضي — ' + pending.name)}&body=${encodeURIComponent(request)}`}>✉️ أرسله بالبريد</a>}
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
