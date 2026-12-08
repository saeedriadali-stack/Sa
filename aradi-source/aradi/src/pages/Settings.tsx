import { useEffect, useRef, useState } from 'react'
import { biometricAvailable, biometricOn, biometricVerify, setBiometric } from '../lib/biometric'
import { useAuth } from '../auth'
import { aiDouble, aiLevel, setAiDouble, setAiLevel, type AiLevel, aiKey, aiOn, setAiKey, setAiOn } from '../lib/aikey'
import { KIND, KIND_ORDER, daysBetween, today } from '../lib/archive'
import { clearFiles, dumpFiles, restoreFiles } from '../lib/files'
import { backupFiles, emptyDb, exportJson, importJson } from '../lib/store'
import { isNative } from '../native'
import { sampleDb } from '../sample'
import { useStore } from '../state'
import { Section, download } from '../ui'
import Team from './Team'

const RULES: ['grandfatherBlocksSiblings' | 'mushtaraka' | 'raddToSpouse', string, string][] = [
  ['grandfatherBlocksSiblings', 'الجد يحجب الإخوة', 'قول أبي حنيفة. عند إيقافه لا يحسب التطبيق مسائل الجد مع الإخوة ويطلب إدخالها يدوياً.'],
  ['mushtaraka', 'المسألة المشتركة: إشراك الأشقاء مع الإخوة لأم في الثلث', 'عند إيقافه لا يأخذ الأشقاء شيئاً إذا استغرقت الفروض التركة.'],
  ['raddToSpouse', 'الردّ على أحد الزوجين إن لم يوجد وارث آخر', 'عند إيقافه يطلب التطبيق إدخال الأنصبة يدوياً في هذه الحالة.'],
]

export default function Settings() {
  const { db, update, replace } = useStore()
  const auth = useAuth()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const stamp = () => { try { localStorage.setItem('aradi-last-backup', today()) } catch { /* storage blocked */ } setMsg({ ok: true, text: 'صُدّرت النسخة. احفظ الملف في مكان آمن خارج هذا الجهاز.' }) }
  const load = async (f: File | undefined) => {
    if (!f) return
    try {
      const body = await f.text(); const next = importJson(body)
      if ((db.persons.length || db.parcels.length || db.docs.length) && !confirm('سيُستبدل كل ما في التطبيق بمحتوى الملف. متابعة؟')) return
      const files = backupFiles(body); await restoreFiles(files)
      replace(next); setMsg({ ok: true, text: `تم الاستيراد: ${next.parcels.length} قطعة، ${next.persons.length} شخص، ${next.docs.length} كتاب، ${Object.keys(files).length} ملف.` })
    } catch (err) { setMsg({ ok: false, text: (err as Error).message }) }
    finally { if (file.current) file.current.value = '' }
  }
  return <>
    <div className="pagehead"><h1>الإعدادات والنسخ الاحتياطي</h1></div>
    <Section title="الحساب">
      <p>{auth.isDeveloper ? '🛡️ مطوّر' : '👤 مستخدم مسجَّل'}: <b>{auth.grant.name}</b> — {auth.grant.expires ? `التفعيل سارٍ حتى ${auth.grant.expires} (باقٍ ${daysBetween(today(), auth.grant.expires)} يوماً)` : 'تفعيل بلا تاريخ انتهاء'}.</p>
      <button className="btn" onClick={() => { if (confirm('الخروج يقفل التطبيق على هذا الجهاز حتى إدخال رمز التفعيل أو كلمة سر المطوّر من جديد. بياناتك تبقى محفوظة. متابعة؟')) auth.signOut() }}>تسجيل الخروج من هذا الجهاز</button>
    </Section>
    <Team />
    <Fingerprint />
    <Install />
    <AiSettings />
    <Section title="النسخ الاحتياطي" note="البيانات محفوظة في هذا المتصفح فقط. مسح بيانات المتصفح يمحوها، فصدّر نسخة بعد كل عمل مهم.">
      <div className="inline wrap">
        <button className="btn primary" onClick={async () => { download(`aradi-${new Date().toISOString().slice(0, 10)}.json`, exportJson(db, await dumpFiles([...new Set([...[...db.docs, ...db.reports, ...db.seizures].flatMap(d => d.files.map(f => f.id)), ...(db.settings.reportTemplate ? [db.settings.reportTemplate.id] : [])])])), 'application/json'); stamp() }}>تصدير نسخة كاملة (مع الملفات)</button>
        <button className="btn" onClick={() => download(`aradi-${new Date().toISOString().slice(0, 10)}-بلا-ملفات.json`, exportJson(db), 'application/json')}>تصدير البيانات فقط</button>
        <button className="btn" onClick={() => file.current?.click()}>استيراد نسخة…</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => load(e.target.files?.[0])} />
      </div>
      {msg && <p className={msg.ok ? 'note' : 'refuse'} role="status">{msg.text}</p>}
    </Section>
    <Section title="الدائرة وترويسة الرد" note="تظهر في أعلى ورقة الرد المطبوعة وفي التوقيع.">
      <div className="form">
        <label className="field"><span>اسم الدائرة</span><input value={db.settings.office.name} onChange={e => update(d => { d.settings.office.name = e.target.value })} /></label>
        <label className="field"><span>الجهة التابعة لها (السطر الأعلى)</span><input value={db.settings.office.authority} onChange={e => update(d => { d.settings.office.authority = e.target.value })} /></label>
        <label className="field"><span>اسم الموقِّع</span><input value={db.settings.office.signatory} onChange={e => update(d => { d.settings.office.signatory = e.target.value })} /></label>
        <label className="field"><span>صفته</span><input placeholder="مدير الدائرة" value={db.settings.office.title} onChange={e => update(d => { d.settings.office.title = e.target.value })} /></label>
      </div>
    </Section>
    <Section title="المكاتب وبنود التقرير الشهري" note="سطر لكل مكتب وسطر لكل بند. البنود الموجودة أمثلة: اكتب مكانها بنود نموذج التقرير عندكم بالأسماء نفسها، فبها يتعرّف التطبيق على الأرقام في الملفات الممسوحة.">
      <div className="form">
        <label className="field"><span>المكاتب</span><textarea rows={5} defaultValue={db.settings.offices.join('\n')} onBlur={e => { const list = [...new Set(e.target.value.split('\n').map(x => x.trim()).filter(Boolean))]; update(d => { d.settings.offices = list }) }} /></label>
        <label className="field"><span>بنود التقرير</span><textarea rows={5} defaultValue={db.settings.indicators.map(i => i.label).join('\n')} onBlur={e => { const labels = [...new Set(e.target.value.split('\n').map(x => x.trim()).filter(Boolean))]; update(d => { d.settings.indicators = labels.map(label => d.settings.indicators.find(i => i.label === label) ?? { id: 'i' + Math.random().toString(36).slice(2, 9), label }) }) }} /></label>
      </div>
      <p className="muted">تغيير اسم بند هنا يُنشئ بنداً جديداً فارغاً. لتعديل اسم بند أو مكتب مع بقاء أرقامه، استعمل «تعديل البنود والمكاتب» في صفحة التقارير.</p>
    </Section>
    <Section title="الأحواض المعلّقة">
      <div className="form">
        <label className="field"><span>مدة الاعتراض بعد التعليق (أيام)</span><input type="number" min="1" max="365" className="num" value={db.settings.postingDays} onChange={e => update(d => { d.settings.postingDays = Math.max(1, Math.min(365, Number(e.target.value) || 30)) })} /></label>
        <label className="field"><span>رابط صفحة الدائرة على الفيسبوك</span><input dir="ltr" type="url" placeholder="https://www.facebook.com/…" value={db.settings.links.facebook} onChange={e => update(d => { d.settings.links.facebook = e.target.value.trim() })} /></label>
        <label className="field"><span>رابط جداول الحقوق في موقع الهيئة</span><input dir="ltr" type="url" placeholder="https://" value={db.settings.links.authority} onChange={e => update(d => { d.settings.links.authority = e.target.value.trim() })} /></label>
        <label className="field wide"><span>بلدات المحافظة (سطر لكل بلدة)</span><textarea rows={4} defaultValue={db.settings.localities.join('\n')} onBlur={e => { const list = [...new Set(e.target.value.split('\n').map(x => x.trim()).filter(Boolean))]; update(d => { d.settings.localities = list }) }} /></label>
      </div>
    </Section>
    <Section title="مهلة الرد الافتراضية" note="عدد الأيام من تاريخ الورود. تُقترح عند أرشفة الكتاب ويمكن تغيير الموعد لكل كتاب.">
      <div className="form">{KIND_ORDER.map(k => <label key={k} className="field"><span>{KIND[k]}</span><input type="number" min="0" max="365" className="num" value={db.settings.replyDays[k]} onChange={e => update(d => { d.settings.replyDays[k] = Math.max(0, Math.min(365, Number(e.target.value) || 0)) })} /></label>)}</div>
    </Section>
    <Section title="قواعد الفريضة الشرعية" note="ثلاث مسائل اختلف فيها الفقه والتطبيق. القيم الافتراضية اجتهاد من مُعدّ التطبيق ولم يراجعها مختص؛ اضبطها على ما تعمل به المحكمة عندك.">
      {RULES.map(([k, title, hint]) => <label key={k} className="check rule"><input type="checkbox" checked={db.settings[k]} onChange={e => update(d => { d.settings[k] = e.target.checked })} /><span><b>{title}</b><small>{hint}</small></span></label>)}
    </Section>
    <Section title="حدود التطبيق">
      <ul className="plain">
        <li>الفريضة الشرعية: أصحاب الفروض والعصبات والحجب والعول والردّ والوصية الواجبة. ذوو الأرحام والحمل والمفقود والوصايا والديون تُدخل أنصبتها يدوياً من الحجة.</li>
        <li>قانون الانتقال (الأراضي الأميرية): الدرجتان الأولى والثانية والزوج. الدرجة الثالثة تُدخل يدوياً. قواعده هنا غير مراجَعة من مختص.</li>
        <li>التحقق من الحجة حسابي فقط، ولا يثبت صحة صدورها.</li>
      </ul>
    </Section>
    <Section title="البيانات">
      <div className="inline wrap">
        <button className="btn" onClick={() => { if (!(db.persons.length || db.parcels.length || db.docs.length) || confirm('سيُستبدل كل ما في التطبيق بالمثال التجريبي. متابعة؟')) replace(sampleDb()) }}>تحميل المثال التجريبي</button>
        <button className="btn danger" onClick={() => { if (confirm('حذف كل القطع والأشخاص والتركات والأرشيف وملفاته من هذا الجهاز؟ لا يمكن التراجع.')) { void clearFiles(); replace(emptyDb()) } }}>حذف كل البيانات</button>
      </div>
    </Section>
  </>
}

/** Offered only where the browser can install the hosted app (Android, desktop Chrome/Edge). */
/** Shown only on a phone with a fingerprint or face enrolled. */
function Fingerprint() {
  const [can, setCan] = useState(false); const [on, setOn] = useState(biometricOn)
  useEffect(() => { void biometricAvailable().then(setCan) }, [])
  if (!can) return null
  return <Section title="👆 الدخول بالبصمة" note="افتح التطبيق ببصمة الإصبع أو الوجه المسجّلة في هاتفك بدل كتابة كلمة السر. كلمة السر تبقى صالحة دائماً.">
    <label className="check"><input type="checkbox" checked={on} onChange={async e => { const want = e.target.checked; if (want && !(await biometricVerify())) return; setBiometric(want); setOn(want) }} /><span>استعمل البصمة عند فتح التطبيق</span></label>
  </Section>
}

function Install() {
  const [prompt, setPrompt] = useState<(Event & { prompt(): Promise<unknown> }) | null>(null)
  const [installed, setInstalled] = useState(() => matchMedia('(display-mode: standalone)').matches)
  useEffect(() => {
    const ready = (e: Event) => { e.preventDefault(); setPrompt(e as Event & { prompt(): Promise<unknown> }) }
    const done = () => { setInstalled(true); setPrompt(null) }
    addEventListener('beforeinstallprompt', ready); addEventListener('appinstalled', done)
    return () => { removeEventListener('beforeinstallprompt', ready); removeEventListener('appinstalled', done) }
  }, [])
  if (location.protocol === 'file:' || isNative()) return null
  return <Section title="تثبيت التطبيق" note="يظهر بأيقونة على الشاشة الرئيسية أو سطح المكتب، ويفتح في نافذته، ويعمل بلا إنترنت.">
    {installed ? <p className="note">التطبيق مثبَّت على هذا الجهاز ✓</p>
      : prompt ? <button className="btn primary" onClick={() => { void prompt.prompt(); setPrompt(null) }}>📲 ثبّت التطبيق على هذا الجهاز</button>
      : <ul className="plain"><li>أندرويد (Chrome): قائمة ⋮ ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li><li>كمبيوتر (Chrome أو Edge): أيقونة التثبيت في شريط العنوان، أو القائمة ثم «تثبيت أراضي».</li><li>آيفون (Safari): زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».</li></ul>}
  </Section>
}

/** Optional: let Claude read uploaded scans instead of the on-device reader. */
function AiSettings() {
  const [key, setKey] = useState(aiKey); const [on, setOn] = useState(aiOn); const [level, setLevel] = useState(aiLevel); const [double, setDouble] = useState(aiDouble)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false)
  const test = async () => {
    setBusy(true); setMsg(null); setAiKey(key)
    try { const ai = await import('../lib/ai'); setMsg({ ok: true, text: await ai.testKey() }) } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }) } finally { setBusy(false) }
  }
  return <Section title="✨ القراءة بالذكاء الاصطناعي" note="بدلاً من القارئ المحلي المحدود، يقرأ نموذج Claude من Anthropic الملفات الممسوحة (كتب المحاكم، تقارير المكاتب، الإعلانات) ويستخرج بياناتها بدقة أعلى بكثير.">
    <ul className="plain">
      <li><b>الخصوصية:</b> عند تفعيلها يُرسَل الملف الذي ترفعه إلى خوادم Anthropic ليُقرأ. لا يُرسَل شيء آخر من بياناتك.</li>
      <li><b>التكلفة:</b> تُحتسب على مفتاحك حسب الاستعمال؛ الصفحة الممسوحة تكلّف تقديراً بضعة سنتات.</li>
      <li><b>الدقة:</b> أعلى بكثير من القارئ المحلي، لكن لا قارئ يضمن 100%. ما لا يتبيّنه يتركه فارغاً، وتبقى المراجعة عليك.</li>
      <li><b>المفتاح</b> يُحفظ على هذا الجهاز فقط، ولا يدخل في النسخة الاحتياطية.</li>
    </ul>
    <div className="form">
      <label className="field wide"><span>مفتاح Anthropic API</span><input type="password" dir="ltr" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={e => { setKey(e.target.value); setAiKey(e.target.value); if (!e.target.value.trim()) { setAiOn(false); setOn(false) } }} /></label>
    </div>
    <label className="check"><input type="checkbox" checked={on} disabled={!key.trim()} onChange={e => { setAiOn(e.target.checked); setOn(e.target.checked) }} /><span>استعمل الذكاء الاصطناعي في قراءة الملفات المرفوعة</span></label>
    <div className="form">
      <label className="field wide"><span>قوة القراءة</span><select value={level} disabled={!on} onChange={e => { const l = e.target.value as AiLevel; setAiLevel(l); setLevel(l) }}>
        <option value="standard">عادية — Claude Opus 5.5</option><option value="max">القصوى — Claude Fable 5.2 (أقوى نموذج، بنحو ضعف التكلفة وأبطأ)</option></select></label>
    </div>
    <label className="check"><input type="checkbox" checked={double} disabled={!on} onChange={e => { setAiDouble(e.target.checked); setDouble(e.target.checked) }} /><span>قراءة مزدوجة لكتب المحاكم: قراءة ثم مراجعة ثانية لكل تاريخ ورقم مقابل الصورة (أدق، بضعف التكلفة)</span></label>
    <div className="inline wrap"><button className="btn" disabled={!key.trim() || busy} onClick={test}>{busy ? 'جارٍ الاختبار…' : 'اختبر المفتاح'}</button>
      <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">الحصول على مفتاح ↗</a></div>
    {msg && <p className={msg.ok ? 'note' : 'refuse'} role="status">{msg.text}</p>}
  </Section>
}
