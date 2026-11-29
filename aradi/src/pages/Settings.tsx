import { useRef, useState } from 'react'
import { emptyDb, exportJson, importJson } from '../lib/store'
import type { Settings as S } from '../lib/types'
import { sampleDb } from '../sample'
import { useStore } from '../state'
import { Section, download } from '../ui'

const RULES: [keyof S, string, string][] = [
  ['grandfatherBlocksSiblings', 'الجد يحجب الإخوة', 'قول أبي حنيفة. عند إيقافه لا يحسب التطبيق مسائل الجد مع الإخوة ويطلب إدخالها يدوياً.'],
  ['mushtaraka', 'المسألة المشتركة: إشراك الأشقاء مع الإخوة لأم في الثلث', 'عند إيقافه لا يأخذ الأشقاء شيئاً إذا استغرقت الفروض التركة.'],
  ['raddToSpouse', 'الردّ على أحد الزوجين إن لم يوجد وارث آخر', 'عند إيقافه يطلب التطبيق إدخال الأنصبة يدوياً في هذه الحالة.'],
]

export default function Settings() {
  const { db, update, replace } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const load = async (f: File | undefined) => {
    if (!f) return
    try {
      const next = importJson(await f.text())
      if ((db.persons.length || db.parcels.length) && !confirm('سيُستبدل كل ما في التطبيق بمحتوى الملف. متابعة؟')) return
      replace(next); setMsg({ ok: true, text: `تم الاستيراد: ${next.parcels.length} قطعة، ${next.persons.length} شخص.` })
    } catch (err) { setMsg({ ok: false, text: (err as Error).message }) }
    finally { if (file.current) file.current.value = '' }
  }
  return <>
    <div className="pagehead"><h1>الإعدادات والنسخ الاحتياطي</h1></div>
    <Section title="النسخ الاحتياطي" note="البيانات محفوظة في هذا المتصفح فقط. مسح بيانات المتصفح يمحوها، فصدّر نسخة بعد كل عمل مهم.">
      <div className="inline wrap">
        <button className="btn primary" onClick={() => download(`aradi-${new Date().toISOString().slice(0, 10)}.json`, exportJson(db), 'application/json')}>تصدير نسخة احتياطية</button>
        <button className="btn" onClick={() => file.current?.click()}>استيراد نسخة…</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => load(e.target.files?.[0])} />
      </div>
      {msg && <p className={msg.ok ? 'note' : 'refuse'} role="status">{msg.text}</p>}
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
        <button className="btn" onClick={() => { if (!(db.persons.length || db.parcels.length) || confirm('سيُستبدل كل ما في التطبيق بالمثال التجريبي. متابعة؟')) replace(sampleDb()) }}>تحميل المثال التجريبي</button>
        <button className="btn danger" onClick={() => { if (confirm('حذف كل القطع والأشخاص والتركات من هذا الجهاز؟ لا يمكن التراجع.')) replace(emptyDb()) }}>حذف كل البيانات</button>
      </div>
    </Section>
  </>
}
