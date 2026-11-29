import { alternatives } from '../lib/alternatives'
import { useEffect } from 'react'
import { useData, useFlag, useIdList } from '../lib/store'
import { COUNTRY, FORMS, type Ingredient, type Product } from '../lib/types'
import { Organ, organLabel } from '../organs'
import { Back, Badges, Capsule, Draft, Icon, Latin, ProductList, useBand } from '../ui'

const Missing = ({ what }: { what: string }) => (
  <><Back /><div className="empty"><p><strong>{what} غير موجود في الدليل.</strong></p><p>ربما حُذف أو تغيّر رابطه. ارجع للرئيسية وابحث عنه بالاسم.</p></div></>
)

function Facts({ title, items, tone }: { title: string; items: string[]; tone?: 'warn' }) {
  if (!items.length) return null
  return (
    <section className={tone === 'warn' ? 'facts warn' : 'facts'}>
      <h3>{title}</h3>
      <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  )
}

function IngredientInfo({ i }: { i: Ingredient }) {
  return (
    <>
      <Facts title="لماذا يُستخدم" items={i.uses} />
      <Facts title="الأعراض الجانبية الشائعة" items={i.sideEffects} />
      <Facts title="تحذيرات مهمة" items={i.warnings} tone="warn" />
    </>
  )
}

const availText = (p: Product) =>
  p.madeIn === COUNTRY ? 'صناعة فلسطينية' : p.availability[COUNTRY] === 'yes' ? 'متوفر' : p.availability[COUNTRY] === 'no' ? 'غير متوفر' : 'غير مؤكد'

function AltTable({ items }: { items: Product[] }) {
  return (
    <div className="table-wrap">
      <table className="alts">
        <thead><tr><th>الاسم</th><th>التركيز</th><th>الشكل</th><th>الشركة</th><th>في فلسطين</th></tr></thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id}>
              <td><a href={`#/drug/${encodeURIComponent(p.id)}`}><Latin>{p.en}</Latin></a></td>
              <td><Latin>{p.strength || '—'}</Latin></td>
              <td>{FORMS[p.form] ?? p.form}</td>
              <td>{p.company ? <Latin>{p.company}</Latin> : '—'}</td>
              <td>{availText(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Alternatives({ p, compact }: { p: Product; compact: boolean }) {
  const { products } = useData()
  const { exact, sameIngredient } = alternatives(p, products)
  const View = compact ? AltTable : ProductList
  return (
    <section className="alts-section">
      <h2>البدائل</h2>
      {exact.length + sameIngredient.length === 0 && <p className="empty">لا بدائل مسجّلة لهذا الدواء في الدليل بعد.</p>}
      {exact.length > 0 && <><h3 className="group">المادة والتركيز والشكل نفسه</h3><View items={exact} /></>}
      {sameIngredient.length > 0 && <><h3 className="group">المادة نفسها بتركيز أو شكل مختلف</h3><View items={sameIngredient} /></>}
      {exact.length + sameIngredient.length > 0 && <p className="note">تبديل الدواء يكون باستشارة الصيدلي أو الطبيب، خصوصاً عند اختلاف التركيز.</p>}
    </section>
  )
}

export function Drug({ id }: { id: string }) {
  const { prod, ing, cat } = useData()
  const [pharmacist] = useFlag('pharmacist')
  const p = prod.get(id)
  const band = useBand(p ?? ({ ingredientIds: [] } as unknown as Product))
  const saved = useIdList('saved')
  const recent = useIdList('recent')
  useEffect(() => { if (p) recent.touch(p.id) }, [p?.id])  // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return <Missing what="هذا الدواء" />
  const ings = p.ingredientIds.map((x) => ing.get(x)).filter((x): x is Ingredient => !!x)
  const category = cat.get(ings[0]?.category ?? '')
  const otc = ings.length > 0 && ings.every((i) => i.otc)

  const info = ings.map((i) => (
    <section key={i.id} className="ing-block">
      {ings.length > 1 && <h2>{i.ar}</h2>}
      <IngredientInfo i={i} />
    </section>
  ))

  return (
    <>
      <Back href={category ? `#/cat/${category.id}` : '#/'}>{category?.ar ?? 'الرئيسية'}</Back>
      <article>
        <header className="pack" style={band}>
          <div className="pack-face">
            <button type="button" className="save" aria-pressed={saved.has(p.id)} onClick={() => saved.toggle(p.id)}>
              <Icon name="saved" filled={saved.has(p.id)} /> {saved.has(p.id) ? 'محفوظ' : 'احفظ'}
            </button>
            <h1><Latin>{p.en}</Latin></h1>
            <p className="pack-ar">{p.ar}</p>
            <Capsule p={p} />
            <dl className="pack-meta">
              <div><dt>المادة الفعالة</dt><dd>{ings.map((i, n) => <span key={i.id}>{n > 0 && ' + '}<a href={`#/ingredient/${i.id}`}>{i.ar} <Latin>({i.en})</Latin></a></span>)}</dd></div>
              {p.company && <div><dt>الشركة</dt><dd><Latin>{p.company}</Latin></dd></div>}
              <div><dt>الصرف</dt><dd>{otc ? 'بدون وصفة' : 'بوصفة طبية'}</dd></div>
              {p.price && <div><dt>السعر</dt><dd>{p.price}</dd></div>}
            </dl>
            <Badges p={p} />
          </div>
          {category && (
            <a className="acts-on" href={`#/cat/${category.id}`}>
              <Organ category={category.id} size={64} />
              <span><small>يؤثر على</small><strong>{organLabel(category.id)}</strong></span>
            </a>
          )}
        </header>
        {(!p.reviewed || ings.some((i) => !i.reviewed)) && <Draft what="معلومات هذا الدواء" />}
        {pharmacist ? (
          <>
            <Alternatives p={p} compact />
            <details className="more"><summary>معلومات الدواء</summary>{info}</details>
          </>
        ) : (
          <>{info}<Alternatives p={p} compact={false} /></>
        )}
      </article>
    </>
  )
}

export function IngredientPage({ id }: { id: string }) {
  const { ing, cat, products } = useData()
  const i = ing.get(id)
  if (!i) return <Missing what="هذه المادة" />
  const category = cat.get(i.category)
  const mine = products.filter((p) => p.ingredientIds.includes(id))
  return (
    <>
      <Back href={category ? `#/cat/${category.id}` : '#/'}>{category?.ar ?? 'الرئيسية'}</Back>
      <h1>{i.ar}</h1>
      {category && <p className="acts-on inline" style={{ '--band': category.color } as React.CSSProperties}><Organ category={category.id} size={48} /><span><small>يؤثر على</small><strong>{organLabel(category.id)}</strong></span></p>}
      <p className="lead"><Latin>{i.en}</Latin> — {i.otc ? 'يُصرف بدون وصفة' : 'يُصرف بوصفة طبية'}</p>
      {!i.reviewed && <Draft what="معلومات هذه المادة" />}
      <IngredientInfo i={i} />
      <h2>أدوية تحتوي على هذه المادة</h2>
      {mine.length ? <ProductList items={mine} /> : <p className="empty">لا أدوية مسجّلة بهذه المادة في الدليل بعد.</p>}
    </>
  )
}
