import { useMemo, useState } from 'react'
import { availabilityRank } from '../lib/alternatives'
import { go } from '../lib/router'
import { useData, useFlag } from '../lib/store'
import { COUNTRY, FORMS } from '../lib/types'
import { Organ, organLabel } from '../organs'
import { Back, Latin, ProductList } from '../ui'
import { SearchBox } from './Home'

export function Results({ q = '', categoryId }: { q?: string; categoryId?: string }) {
  const data = useData()
  const [pharmacist] = useFlag('pharmacist')
  const [form, setForm] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const category = categoryId ? data.cat.get(categoryId) : undefined

  const found = useMemo(() => {
    if (categoryId) {
      return data.products
        .filter((p) => p.ingredientIds.some((id) => data.ing.get(id)?.category === categoryId))
        .sort((a, b) => availabilityRank(a) - availabilityRank(b) || a.en.localeCompare(b.en))
    }
    return data.search(q)
  }, [data, q, categoryId])

  const forms = [...new Set(found.map((p) => p.form))]
  const shown = found.filter((p) => (!form || p.form === form) && (!onlyAvailable || p.availability[COUNTRY] === 'yes'))
  const inCategory = categoryId ? data.ingredients.filter((i) => i.category === categoryId) : []

  return (
    <>
      <Back />
      {category ? (
        <header className="cat-head" style={{ '--band': category.color } as React.CSSProperties}>
          <Organ category={category.id} size={72} />
          <div><h1>{category.ar}</h1><p>تؤثر على: {organLabel(category.id)}</p></div>
        </header>
      ) : (
        <>
          <h1 className="sr">نتائج البحث</h1>
          <SearchBox key="results" initial={q} autoFocus={!q} onChange={(v) => go(`/search?q=${encodeURIComponent(v)}`, true)} />
        </>
      )}

      {inCategory.length > 0 && (
        <p className="chips">
          {inCategory.map((i) => <a key={i.id} href={`#/ingredient/${i.id}`}>{i.ar}</a>)}
        </p>
      )}

      {pharmacist && found.length > 0 && (
        <div className="filters">
          <label>الشكل
            <select value={form} onChange={(e) => setForm(e.target.value)}>
              <option value="">الكل</option>
              {forms.map((f) => <option key={f} value={f}>{FORMS[f] ?? f}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} /> المتوفر في فلسطين فقط</label>
        </div>
      )}

      {shown.length > 0 && <p className="count">{shown.length} دواء</p>}
      <ProductList items={shown} />

      {!categoryId && q.trim().length >= 2 && found.length === 0 && (
        <div className="empty">
          <p><strong>لا يوجد دواء بهذا الاسم في الدليل بعد.</strong></p>
          <p>تأكد من الإملاء، أو ابحث بالمادة الفعالة مثل <Latin>paracetamol</Latin>.</p>
        </div>
      )}
      {!categoryId && q.trim().length < 2 && <p className="empty">اكتب حرفين على الأقل من اسم الدواء أو مادته الفعالة.</p>}
      {found.length > 0 && shown.length === 0 && <p className="empty">لا نتائج بهذه التصفية. أزل التصفية لترى كل النتائج.</p>}
    </>
  )
}
