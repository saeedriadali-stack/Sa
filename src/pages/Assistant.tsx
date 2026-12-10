import { useState, useSyncExternalStore } from 'react'
import { AI_ENDPOINT, AssistantError, analyze, looksLikeEmergency, type Analysis, type AssistantInput } from '../lib/ai'
import { availabilityRank } from '../lib/alternatives'
import { useData } from '../lib/store'
import { Back, ProductList } from '../ui'

const URGENCY: Record<Analysis['urgency'], { title: string; tone: string }> = {
  emergency: { title: 'حالة طارئة: اطلب المساعدة الآن', tone: 'flags' },
  see_doctor_soon: { title: 'راجع الطبيب خلال يوم', tone: 'facts warn' },
  see_doctor: { title: 'راجع الطبيب خلال أيام', tone: 'facts warn' },
  self_care: { title: 'تكفي غالباً العناية المنزلية', tone: 'facts calm' },
}
const LIKELIHOOD = { high: 'الأرجح', medium: 'محتمل', low: 'أقل احتمالاً' } as const

function useOnline(): boolean {
  return useSyncExternalStore(
    (l) => { window.addEventListener('online', l); window.addEventListener('offline', l); return () => { window.removeEventListener('online', l); window.removeEventListener('offline', l) } },
    () => navigator.onLine,
  )
}

function Emergency() {
  return (
    <section className="flags" role="alert">
      <h2>ما وصفته قد يكون حالة طارئة</h2>
      <p>لا تنتظر تحليلاً من تطبيق. اتصل بالإسعاف على <strong><bdi dir="ltr">101</bdi></strong> أو اذهب إلى أقرب قسم طوارئ الآن.</p>
    </section>
  )
}

function Result({ a, age }: { a: Analysis; age: string }) {
  const { ing, products } = useData()
  const u = URGENCY[a.urgency]
  return (
    <div className="analysis">
      <section className={u.tone} role={a.urgency === 'emergency' ? 'alert' : undefined}>
        <h2>{u.title}</h2>
        {a.urgencyReason && <p>{a.urgencyReason}</p>}
      </section>

      {a.unclear && a.possibilities.length === 0 && <p className="empty">الوصف لا يكفي لاقتراح احتمالات. أضف تفاصيل أكثر وأعد التحليل.</p>}

      {a.possibilities.length > 0 && (
        <section>
          <h2>احتمالات تناقشها مع الطبيب</h2>
          <p className="note">هذه احتمالات وليست تشخيصاً. التشخيص يحتاج فحصاً من طبيب.</p>
          <ol className="possibilities">
            {a.possibilities.map((p) => (
              <li key={p.name}>
                <div className="poss-head"><strong>{p.name}</strong><span className={`badge like-${p.likelihood}`}>{LIKELIHOOD[p.likelihood]}</span></div>
                {p.why && <p>{p.why}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {a.redFlags.length > 0 && <section className="flags"><h3>اطلب المساعدة فوراً إذا</h3><ul>{a.redFlags.map((x) => <li key={x}>{x}</li>)}</ul></section>}

      {a.otcIngredientIds.length > 0 && (
        <section>
          <h2>قد يخفف الأعراض بدون وصفة</h2>
          <p className="note">اسأل الصيدلي عن الجرعة المناسبة لعمرك وحالتك قبل الاستعمال.</p>
          {a.otcIngredientIds.map((id) => {
            const i = ing.get(id)!
            // Children's products are only offered when the stated age is a child's.
            const child = age.trim() !== '' && Number(age) < 12
            const top = products.filter((p) => p.ingredientIds.length === 1 && p.ingredientIds[0] === id && (child || !/infant|child/i.test(p.en))).sort((x, y) => availabilityRank(x) - availabilityRank(y)).slice(0, 2)
            return <div key={id} className="suggest"><h3><a href={`#/ingredient/${id}`}>{i.ar}</a></h3><ProductList items={top} /></div>
          })}
        </section>
      )}

      {a.selfCare.length > 0 && <section className="facts"><h3>ما تفعله بنفسك</h3><ul>{a.selfCare.map((x) => <li key={x}>{x}</li>)}</ul></section>}
      {a.questions.length > 0 && <section className="facts"><h3>أسئلة تجعل التقدير أدق</h3><ul>{a.questions.map((x) => <li key={x}>{x}</li>)}</ul><p className="note">أضف إجاباتها إلى الوصف وأعد التحليل.</p></section>}
    </div>
  )
}

export function Assistant() {
  const data = useData()
  const [d, setD] = useState<Required<AssistantInput>>({ symptoms: '', age: '', sex: '', duration: '', pregnancy: '', conditions: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Analysis | null>(null)
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setD((x) => ({ ...x, [k]: e.target.value }))
  const urgent = looksLikeEmergency(d.symptoms)
  const online = useOnline()
  const ready = AI_ENDPOINT !== ''

  const submit = async () => {
    if (d.symptoms.trim().length < 10) return setError('صف ما تشعر به بجملة على الأقل.')
    setBusy(true); setError(''); setResult(null)
    try { setResult(await analyze(d, data)) }
    catch (e) { setError(e instanceof AssistantError ? e.message : 'حدث خطأ غير متوقع. أعد المحاولة.') }
    setBusy(false)
  }

  return (
    <>
      <Back href="#/symptoms">الأعراض</Back>
      <header className="assistant-head">
        <span className="bot" aria-hidden="true"><svg viewBox="0 0 48 48"><rect x="9" y="14" width="30" height="24" rx="9" fill="currentColor" fillOpacity=".18" stroke="currentColor" strokeWidth="2.4" /><path d="M24 14V7 M17 25v3 M31 25v3 M19 33h10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><circle cx="24" cy="6" r="2.4" fill="currentColor" /></svg></span>
        <div>
          <h1>المساعد الصحي الذكي</h1>
          <p><span className="badge draft">ذكاء اصطناعي، وليس طبيباً</span></p>
        </div>
      </header>
      <p className="lead">اكتب ما تشعر به بكلماتك. يقترح المساعد احتمالات تناقشها مع الطبيب، ويخبرك بمدى استعجال الحالة. لا يشخّص ولا يصف علاجاً.</p>

      {!ready && <p className="note draft-note">المساعد لم يُفعَّل بعد. يعمل حين يربط صاحب التطبيق خدمة الذكاء الاصطناعي. إلى ذلك الحين استعمل قسم الأعراض أو اسأل الصيدلي.</p>}

      {ready && !online && (
        <p className="note draft-note" role="status">أنت غير متصل بالإنترنت، والمساعد يحتاج اتصالاً ليحلّل الأعراض. يعمل تلقائياً حين يعود الاتصال. إلى ذلك الحين استعمل <a href="#/symptoms">قائمة الأعراض</a> فهي تعمل بدون إنترنت.</p>
      )}

      <form className="form" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <label className="field"><span>بماذا تشعر؟ ومتى بدأ؟ وما الذي يزيده أو يخففه؟</span>
          <textarea id="ai-symptoms" rows={5} maxLength={1500} value={d.symptoms} onChange={set('symptoms')} placeholder="مثال: سعال جاف منذ ثلاثة أيام يزداد ليلاً، مع حرارة خفيفة وألم في الحلق" />
        </label>
        {urgent && <Emergency />}
        <div className="grid3">
          <label className="field"><span>العمر</span><input id="ai-age" type="text" inputMode="numeric" value={d.age} onChange={set('age')} /></label>
          <label className="field"><span>الجنس</span><select id="ai-sex" value={d.sex} onChange={set('sex')}><option value="">لا أحدد</option><option>ذكر</option><option>أنثى</option></select></label>
          <label className="field"><span>حمل أو رضاعة</span><select id="ai-preg" value={d.pregnancy} onChange={set('pregnancy')}><option value="">لا</option><option>حامل</option><option>مرضعة</option></select></label>
        </div>
        <label className="field"><span>أمراض مزمنة أو أدوية تأخذها دائماً (اختياري)</span><input id="ai-cond" type="text" value={d.conditions} onChange={set('conditions')} /></label>
        <p className="note">ما تكتبه يُرسَل إلى خدمة ذكاء اصطناعي لتحليله ولا يُحفظ في التطبيق. لا تكتب اسمك أو رقم هويتك.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button type="submit" className="primary big" disabled={!ready || !online || busy}>{!ready ? 'التحليل غير مفعّل بعد' : busy ? 'يحلّل الأعراض…' : online ? 'حلّل الأعراض' : 'يحتاج اتصالاً بالإنترنت'}</button></div>
      </form>

      {result && <Result a={result} age={d.age} />}
      <p className="note">المساعد قد يخطئ. إن ساءت حالتك أو لم تتحسن، راجع الطبيب مهما كان ما كتبه.</p>
    </>
  )
}
