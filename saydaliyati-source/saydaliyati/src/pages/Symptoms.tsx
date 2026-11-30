import { availabilityRank } from '../lib/alternatives'
import { useData, useFlag } from '../lib/store'
import { AREAS } from '../lib/types'
import { Back, Draft, ProductList } from '../ui'

export function Symptoms() {
  const { symptoms } = useData()
  const [review] = useFlag('review')
  const visible = symptoms.filter((s) => s.reviewed || review)
  return (
    <>
      <Back />
      <h1>بماذا تشعر؟</h1>
      <p className="lead">اختر العَرَض لترى ما يناسبه من أدوية بدون وصفة، ومتى يجب أن تراجع الطبيب. هذا القسم لا يشخّص الأمراض.</p>
      <a className="symptom-door ai-door" href="#/assistant">
        <span><strong>اكتب أعراضك بكلماتك</strong><span>المساعد الصحي الذكي يقترح احتمالات تناقشها مع الطبيب.</span></span>
        <span className="door-go" aria-hidden="true">‹</span>
      </a>
      {visible.length === 0 && (
        <div className="empty">
          <p><strong>هذا القسم يُراجَع الآن.</strong></p>
          <p>لا ننشر نصيحة عن عَرَض قبل أن يعتمدها صيدلي. إلى أن يُفتح، ابحث عن الدواء باسمه أو اسأل الصيدلي.</p>
        </div>
      )}
      {Object.entries(AREAS).map(([area, label]) => {
        const items = visible.filter((s) => s.area === area)
        if (!items.length) return null
        return (
          <section key={area}>
            <h2>{label}</h2>
            <p className="chips big">
              {items.map((s) => <a key={s.id} href={`#/symptom/${s.id}`}>{s.ar}{!s.reviewed && <span className="badge draft">قيد المراجعة</span>}</a>)}
            </p>
          </section>
        )
      })}
    </>
  )
}

export function SymptomPage({ id }: { id: string }) {
  const { symptoms, ing, products } = useData()
  const [review] = useFlag('review')
  const s = symptoms.find((x) => x.id === id)
  if (!s || (!s.reviewed && !review)) {
    return <><Back href="#/symptoms">الأعراض</Back><div className="empty"><p><strong>هذا العَرَض غير منشور بعد.</strong></p><p>يُنشر بعد أن يعتمده صيدلي.</p></div></>
  }
  return (
    <>
      <Back href="#/symptoms">الأعراض</Back>
      <h1>{s.ar}</h1>
      {!s.reviewed && <Draft what="هذه الصفحة" />}
      <section className="flags">
        <h2>راجع الطبيب فوراً إذا</h2>
        <ul>{s.redFlags.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <h2>ما يناسب بدون وصفة</h2>
      {s.ingredientIds.map((iid) => {
        const i = ing.get(iid)
        if (!i) return null
        const top = products.filter((p) => p.ingredientIds.length === 1 && p.ingredientIds[0] === iid)
          .sort((a, b) => availabilityRank(a) - availabilityRank(b)).slice(0, 3)
        return (
          <section key={iid} className="suggest">
            <h3><a href={`#/ingredient/${iid}`}>{i.ar}</a></h3>
            {i.warnings.length > 0 && <p className="note">{i.warnings[0]}</p>}
            <ProductList items={top} />
          </section>
        )
      })}
      <section className="facts">
        <h3>نصائح بدون دواء</h3>
        <ul>{s.advice.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <p className="note">اقرأ نشرة الدواء، واسأل الصيدلي عن الجرعة المناسبة لعمرك وحالتك، خصوصاً للأطفال والحوامل وأصحاب الأمراض المزمنة.</p>
    </>
  )
}
