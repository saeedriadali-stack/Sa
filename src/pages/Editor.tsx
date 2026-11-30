import { useEffect, useState } from 'react'
import { useUser } from '../lib/auth'
import { PublishError, publishEdits } from '../lib/publish'
import { discardEdits, exportEdits, saveItem, storage, useData, useFlag, type Data } from '../lib/store'
import { AREAS, COUNTRY, FORMS, type Ingredient, type Item, type Kind, type Product, type Symptom } from '../lib/types'
import { Back, Latin } from '../ui'

type Draft = Record<string, string | boolean | string[]>
type Field = { key: string; label: string; type: 'text' | 'lines' | 'bool' | 'select' | 'pick'; options?: [string, string][]; ltr?: boolean; hint?: string }

const TABS: [Kind, string][] = [['products', 'الأدوية'], ['ingredients', 'المواد الفعالة'], ['symptoms', 'الأعراض']]
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function fieldsFor(kind: Kind, data: Data): Field[] {
  const reviewed: Field = { key: 'reviewed', label: 'راجعتُ هذه المعلومات وأعتمدها', type: 'bool' }
  if (kind === 'products') return [
    { key: 'en', label: 'الاسم التجاري بالإنجليزية', type: 'text', ltr: true },
    { key: 'ar', label: 'الاسم التجاري بالعربية', type: 'text' },
    { key: 'ingredientIds', label: 'المادة الفعالة (أكثر من واحدة للأدوية المركّبة)', type: 'pick', options: data.ingredients.map((i) => [i.id, `${i.ar} — ${i.en}`]) },
    { key: 'strength', label: 'التركيز', type: 'text', ltr: true, hint: 'مثال: 500 mg' },
    { key: 'form', label: 'الشكل الصيدلاني', type: 'select', options: Object.entries(FORMS) },
    { key: 'company', label: 'الشركة', type: 'text', ltr: true },
    { key: 'madeInPS', label: 'صناعة فلسطينية', type: 'bool' },
    { key: 'avail', label: 'التوفر في فلسطين', type: 'select', options: [['yes', 'متوفر'], ['no', 'غير متوفر'], ['unknown', 'غير مؤكد']] },
    { key: 'price', label: 'السعر (اختياري)', type: 'text', hint: 'مثال: 12 شيكل' },
    reviewed,
  ]
  if (kind === 'ingredients') return [
    { key: 'en', label: 'الاسم العلمي بالإنجليزية', type: 'text', ltr: true },
    { key: 'ar', label: 'الاسم بالعربية', type: 'text' },
    { key: 'category', label: 'التصنيف', type: 'select', options: data.categories.map((c) => [c.id, c.ar]) },
    { key: 'otc', label: 'يُصرف بدون وصفة', type: 'bool' },
    { key: 'uses', label: 'لماذا يُستخدم (كل سطر نقطة)', type: 'lines' },
    { key: 'sideEffects', label: 'الأعراض الجانبية الشائعة (كل سطر نقطة)', type: 'lines' },
    { key: 'warnings', label: 'تحذيرات مهمة (كل سطر نقطة)', type: 'lines' },
    reviewed,
  ]
  return [
    { key: 'ar', label: 'اسم العَرَض', type: 'text' },
    { key: 'area', label: 'منطقة الجسم', type: 'select', options: Object.entries(AREAS) },
    { key: 'ingredientIds', label: 'المواد المناسبة (بدون وصفة فقط)', type: 'pick', options: data.ingredients.filter((i) => i.otc).map((i) => [i.id, `${i.ar} — ${i.en}`]) },
    { key: 'redFlags', label: 'متى يجب مراجعة الطبيب فوراً (كل سطر نقطة)', type: 'lines' },
    { key: 'advice', label: 'نصائح بدون دواء (كل سطر نقطة)', type: 'lines' },
    reviewed,
  ]
}

function toDraft(kind: Kind, item?: Item): Draft {
  if (kind === 'products') {
    const p = item as Product | undefined
    return { en: p?.en ?? '', ar: p?.ar ?? '', ingredientIds: p?.ingredientIds ?? [], strength: p?.strength ?? '', form: p?.form ?? 'tab',
      company: p?.company ?? '', madeInPS: p?.madeIn === COUNTRY, avail: p?.availability[COUNTRY] ?? 'yes', price: p?.price ?? '', reviewed: p?.reviewed ?? true }
  }
  if (kind === 'ingredients') {
    const i = item as Ingredient | undefined
    return { en: i?.en ?? '', ar: i?.ar ?? '', category: i?.category ?? 'analgesic', otc: i?.otc ?? false,
      uses: i?.uses ?? [], sideEffects: i?.sideEffects ?? [], warnings: i?.warnings ?? [], reviewed: i?.reviewed ?? true }
  }
  const s = item as Symptom | undefined
  return { ar: s?.ar ?? '', area: s?.area ?? 'general', ingredientIds: s?.ingredientIds ?? [], redFlags: s?.redFlags ?? [], advice: s?.advice ?? [], reviewed: s?.reviewed ?? true }
}

function fromDraft(kind: Kind, d: Draft, id: string | undefined, original?: Item): Item {
  const str = (k: string) => String(d[k] ?? '').trim()
  const arr = (k: string) => (d[k] as string[]).map((x) => x.trim()).filter(Boolean)
  if (kind === 'products') {
    const old = original as Product | undefined
    const p: Product = { id: id ?? (slug(`${str('en')} ${str('strength')}`) || `p-${Date.now().toString(36)}`), en: str('en'), ar: str('ar'),
      ingredientIds: arr('ingredientIds'), strength: str('strength'), form: str('form'), availability: { ...old?.availability, [COUNTRY]: str('avail') as 'yes' }, reviewed: !!d.reviewed }
    if (str('company')) p.company = str('company')
    if (d.madeInPS) p.madeIn = COUNTRY
    else if (old?.madeIn && old.madeIn !== COUNTRY) p.madeIn = old.madeIn
    if (str('price')) p.price = str('price')
    // Keep the published key order so an unchanged item is recognised as unchanged.
    const { id: pid, en, ar, ingredientIds, strength, form, company, madeIn, availability, price, reviewed } = p
    return JSON.parse(JSON.stringify({ id: pid, en, ar, ingredientIds, strength, form, company, madeIn, availability, price, reviewed }))
  }
  if (kind === 'ingredients') {
    return { id: id ?? (slug(str('en')) || `i-${Date.now().toString(36)}`), en: str('en'), ar: str('ar'), category: str('category'), otc: !!d.otc,
      uses: arr('uses'), sideEffects: arr('sideEffects'), warnings: arr('warnings'), reviewed: !!d.reviewed }
  }
  return { id: id ?? `s-${Date.now().toString(36)}`, ar: str('ar'), area: str('area'), ingredientIds: arr('ingredientIds'), advice: arr('advice'), redFlags: arr('redFlags'), reviewed: !!d.reviewed }
}

function Picker({ options, value, onChange }: { options: [string, string][]; value: string[]; onChange: (v: string[]) => void }) {
  const [f, setF] = useState('')
  const shown = options.filter(([id, label]) => value.includes(id) || label.toLowerCase().includes(f.toLowerCase()))
  return (
    <div className="picker">
      <input type="search" placeholder="اكتب للتصفية" value={f} onChange={(e) => setF(e.target.value)} aria-label="تصفية القائمة" />
      <div className="picker-list">
        {shown.map(([id, label]) => (
          <label key={id} className="check">
            <input type="checkbox" checked={value.includes(id)} onChange={(e) => onChange(e.target.checked ? [...value, id] : value.filter((x) => x !== id))} /> {label}
          </label>
        ))}
      </div>
    </div>
  )
}

function Form({ kind, item, data, onDone }: { kind: Kind; item?: Item; data: Data; onDone: () => void }) {
  const [d, setD] = useState<Draft>(() => toDraft(kind, item))
  const [error, setError] = useState('')
  const set = (k: string, v: Draft[string]) => setD((x) => ({ ...x, [k]: v }))
  const submit = () => {
    const next = fromDraft(kind, d, item?.id, item)
    const name = 'en' in next ? next.en || next.ar : next.ar
    if (!name) return setError('اكتب الاسم قبل الحفظ.')
    if ('ingredientIds' in next && next.ingredientIds.length === 0) return setError('اختر مادة فعالة واحدة على الأقل.')
    if (!item && (data[kind] as Item[]).some((x) => x.id === next.id)) return setError('يوجد عنصر بهذا الاسم والتركيز. عدّل الموجود بدل إضافة جديد.')
    saveItem(kind, next)
    onDone()
  }
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <h2>{item ? 'تعديل' : 'إضافة جديد'}</h2>
      {fieldsFor(kind, data).map((f) => {
        const v = d[f.key]
        if (f.type === 'bool') return <label key={f.key} className="check"><input type="checkbox" checked={!!v} onChange={(e) => set(f.key, e.target.checked)} /> {f.label}</label>
        return (
          <label key={f.key} className="field">
            <span>{f.label}</span>
            {f.type === 'text' && <input type="text" dir={f.ltr ? 'ltr' : undefined} placeholder={f.hint} value={v as string} onChange={(e) => set(f.key, e.target.value)} />}
            {f.type === 'lines' && <textarea rows={4} value={(v as string[]).join('\n')} onChange={(e) => set(f.key, e.target.value.split('\n'))} />}
            {f.type === 'select' && <select value={v as string} onChange={(e) => set(f.key, e.target.value)}>{f.options!.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>}
            {f.type === 'pick' && <Picker options={f.options!} value={v as string[]} onChange={(x) => set(f.key, x)} />}
          </label>
        )
      })}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary">احفظ</button>
        <button type="button" onClick={onDone}>إلغاء</button>
      </div>
    </form>
  )
}

export function Editor() {
  const user = useUser()
  if (user?.role !== 'developer') {
    return (
      <>
        <Back />
        <div className="empty">
          <p><strong>المحرر لحسابات المطوّرين.</strong></p>
          <p>{user ? 'حسابك حساب مستخدم عادي. سجّل الدخول بحساب مطوّر لتضيف وتعدّل.' : 'سجّل الدخول بحساب مطوّر لتضيف وتعدّل.'} <a href="#/account">{user ? 'حسابي' : 'تسجيل الدخول'}</a></p>
        </div>
      </>
    )
  }
  return <EditorInner by={`${user.name} (${user.username})`} />
}

function EditorInner({ by }: { by: string }) {
  const data = useData()
  const [, setReview] = useFlag('review')
  const [kind, setKind] = useState<Kind>('products')
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const [onlyDrafts, setOnlyDrafts] = useState(true)
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(40)
  const [confirming, setConfirming] = useState(false)
  const [sent, setSent] = useState('')
  const [token, setToken] = useState(() => storage.get('saydaliyati.publishToken') ?? '')
  const [publishing, setPublishing] = useState(false)
  const [problem, setProblem] = useState('')
  // Opening the editor turns on review mode, so drafts become visible across the app on this device.
  useEffect(() => { setReview(true) }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  const all = data[kind] as Item[]
  const label = (x: Item) => ('en' in x ? `${x.en} ${x.ar}` : x.ar)
  const items = all.filter((x) => (!onlyDrafts || !x.reviewed) && label(x).toLowerCase().includes(filter.toLowerCase()))
  const drafts = all.filter((x) => !x.reviewed).length

  const fileName = `saydaliyati-edits-${new Date().toISOString().slice(0, 10)}.json`
  const copy = () => navigator.clipboard.writeText(exportEdits(by)).then(
    () => setSent('نُسخت التعديلات. الصقها في رسالة للمبرمج.'),
    () => { (document.getElementById('export-text') as HTMLTextAreaElement | null)?.select(); setSent('انسخ النص من المربع أدناه وأرسله للمبرمج.') })
  // One tap opens the phone's share sheet (WhatsApp, email…) with the edits attached.
  const send = async () => {
    const text = exportEdits(by)
    const file = new File([text], fileName, { type: 'application/json' })
    const title = `تعديلات صيدليتي من ${by}`
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title, text: title })
      else if (navigator.share) await navigator.share({ title, text })
      else return copy()
      setSent('فُتحت نافذة الإرسال. اختر المبرمج وأرسل.')
    } catch (e) { if ((e as Error).name !== 'AbortError') copy() }
  }
  const publish = async () => {
    setPublishing(true); setProblem(''); setSent('')
    try {
      await publishEdits(token, exportEdits(by), by)
      storage.set('saydaliyati.publishToken', token.trim())
      setSent('نُشرت التعديلات. تصل للجميع خلال دقيقتين تقريباً، ويظهر لهم شريط «تحديث جديد جاهز».')
    } catch (e) { setProblem(e instanceof PublishError ? e.message : 'حدث خطأ غير متوقع. تعديلاتك ما زالت محفوظة على هذا الجهاز.') }
    setPublishing(false)
  }
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([exportEdits(by)], { type: 'application/json' }))
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  if (editing) return <><Back href="#/editor">المحرر</Back><Form kind={kind} item={editing === 'new' ? undefined : editing} data={data} onDone={() => setEditing(null)} /></>

  return (
    <>
      <Back />
      <h1>المحرر</h1>
      <p className="lead">راجِع المسودات واعتمدها، وأضف الأدوية الناقصة. تعديلاتك تُحفظ على هذا الجهاز وتظهر لك فوراً، وتصل للناس بعد إرسالها للمبرمج ونشرها.</p>

      <section className="export">
        <p><strong>{data.pending === 0 ? 'لا تعديلات بانتظار التصدير.' : `${data.pending} تعديل محفوظ على هذا الجهاز لم يُنشر بعد.`}</strong></p>
        <div className="actions">
          <button className="primary" disabled={data.pending === 0 || publishing || !token.trim()} onClick={publish}>{publishing ? 'ينشر…' : 'انشر التعديلات الآن'}</button>
          <button disabled={data.pending === 0} onClick={send}>أرسل التعديلات للمبرمج</button>
          <button disabled={data.pending === 0} onClick={download}>نزّل ملفاً</button>
          {confirming
            ? <><button onClick={() => { discardEdits(); setConfirming(false) }}>نعم، احذفها نهائياً</button><button onClick={() => setConfirming(false)}>تراجع</button></>
            : <button disabled={data.pending === 0} onClick={() => setConfirming(true)}>احذف التعديلات غير المنشورة</button>}
        </div>
        {confirming && <p className="error" role="alert">تُحذف كل التعديلات غير المنشورة من هذا الجهاز، ولا يمكن استرجاعها.</p>}
        {data.pending > 0 && (
          <details>
            <summary>أو انسخ التعديلات كنص</summary>
            <textarea id="export-text" readOnly rows={5} value={exportEdits(by)} onFocus={(e) => e.target.select()} />
            <button onClick={copy}>انسخ</button>
          </details>
        )}
        {problem && <p className="error" role="alert">{problem}</p>}
        {sent && <p className="ok" role="status">{sent}</p>}
        <details open={!token.trim()}>
          <summary>رمز النشر المباشر</summary>
          <label className="field"><span>رمز وصول GitHub بصلاحية الكتابة على مستودع التطبيق. يُحفظ على هذا الجهاز فقط بعد أول نشر ناجح.</span>
            <input id="publish-token" type="password" dir="ltr" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
          </label>
        </details>
        <p className="note">بدون رمز النشر: أرسل الملف للمبرمج ليرفعه إلى المجلد <Latin>data/incoming</Latin>.</p>
      </section>

      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={k === kind} onClick={() => { setKind(k); setLimit(40) }}>{l}</button>)}
      </div>
      <div className="filters">
        <input type="search" placeholder="ابحث في القائمة" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="ابحث في القائمة" />
        <label className="check"><input type="checkbox" checked={onlyDrafts} onChange={(e) => setOnlyDrafts(e.target.checked)} /> المسودات فقط ({drafts})</label>
        <button className="primary" onClick={() => setEditing('new')}>أضف جديداً</button>
      </div>

      {items.length === 0 && <p className="empty">{onlyDrafts ? 'لا مسودات هنا. كل ما في هذه القائمة معتمد.' : 'لا نتائج بهذا البحث.'}</p>}
      <ul className="edit-list">
        {items.slice(0, limit).map((x) => (
          <li key={x.id}>
            <span className="edit-name">{'en' in x ? <><Latin>{x.en}</Latin> {x.ar}{'strength' in x && <> — <Latin>{x.strength}</Latin></>}</> : x.ar}</span>
            {x.reviewed ? <span className="badge local">معتمد</span> : <button onClick={() => saveItem(kind, { ...x, reviewed: true })}>اعتمد</button>}
            <button onClick={() => setEditing(x)}>عدّل</button>
          </li>
        ))}
      </ul>
      {items.length > limit && <button onClick={() => setLimit(limit + 40)}>اعرض المزيد ({items.length - limit})</button>}
    </>
  )
}
