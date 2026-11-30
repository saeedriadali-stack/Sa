import { useState } from 'react'
import { login, logout, register, useUser } from '../lib/auth'
import { Back } from '../ui'

export function Account({ gate }: { gate?: boolean }) {
  const user = useUser()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [d, setD] = useState({ username: '', name: '', password: '', devCode: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: e.target.value }))

  if (user) {
    return (
      <>
        <Back />
        <h1>حسابي</h1>
        <dl className="pack-meta account">
          <div><dt>الاسم</dt><dd>{user.name}</dd></div>
          <div><dt>اسم المستخدم</dt><dd><bdi dir="ltr">{user.username}</bdi></dd></div>
          <div><dt>نوع الحساب</dt><dd>{user.role === 'developer' ? 'مطوّر: يضيف ويعدّل ويعتمد كل محتوى التطبيق' : 'مستخدم'}</dd></div>
        </dl>
        <div className="actions">
          {user.role === 'developer' && <a className="button primary" href="#/editor">افتح المحرر</a>}
          <button onClick={logout}>سجّل الخروج</button>
        </div>
        <p className="note">الحساب محفوظ على هذا الجهاز. على جهاز آخر أنشئه من جديد، إلى أن تُفعَّل الحسابات المشتركة بين الأجهزة.</p>
      </>
    )
  }

  const submit = async () => {
    setBusy(true); setError('')
    try { await (mode === 'login' ? login(d.username, d.password) : register(d)) }
    catch (e) { setError(e instanceof Error && /[؀-ۿ]/.test(e.message) ? e.message : 'تعذّر إتمام العملية على هذا المتصفح. جرّب متصفحاً أحدث.') }
    setBusy(false)
  }
  return (
    <>
      {!gate && <Back />}
      <h1>{mode === 'login' ? 'تسجيل الدخول' : 'حساب جديد'}</h1>
      {gate && <p className="lead">سجّل الدخول باسم المستخدم وكلمة المرور لتستخدم صيدليتي. إن لم يكن لك حساب على هذا الجهاز فأنشئ واحداً.</p>}
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError('') }}>عندي حساب</button>
        <button role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError('') }}>حساب جديد</button>
      </div>
      <form className="form tab-body" onSubmit={(e) => { e.preventDefault(); submit() }}>
        {mode === 'register' && <label className="field"><span>الاسم</span><input id="acc-name" type="text" autoComplete="name" value={d.name} onChange={set('name')} /></label>}
        <label className="field"><span>اسم المستخدم</span><input id="acc-user" type="text" dir="ltr" autoComplete="username" autoCapitalize="none" value={d.username} onChange={set('username')} /></label>
        <label className="field"><span>كلمة المرور{mode === 'register' && ' (8 أحرف على الأقل)'}</span><input id="acc-pass" type="password" dir="ltr" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={d.password} onChange={set('password')} /></label>
        {mode === 'register' && (
          <label className="field"><span>رمز المطوّر (للمطوّرين فقط، اتركه فارغاً لحساب عادي)</span><input id="acc-code" type="text" dir="ltr" autoComplete="off" autoCapitalize="characters" value={d.devCode} onChange={set('devCode')} /></label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button type="submit" className="primary" disabled={busy}>{busy ? 'لحظة…' : mode === 'login' ? 'سجّل الدخول' : 'أنشئ الحساب'}</button></div>
      </form>
    </>
  )
}
