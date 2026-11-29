import type { CSSProperties, ReactNode } from 'react'
import { useData, useFlag } from './lib/store'
import { COUNTRY, FORMS, type Product } from './lib/types'

export const Latin = ({ children }: { children: ReactNode }) => <bdi dir="ltr" lang="en">{children}</bdi>

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 48 48" aria-hidden="true">
      <g transform="rotate(-38 24 24)">
        <rect x="6" y="15" width="36" height="18" rx="9" fill="var(--on-green)" />
        <path d="M24 15h9a9 9 0 0 1 0 18h-9z" fill="var(--amber)" />
      </g>
    </svg>
  )
}

export function Shell({ home, children }: { home: boolean; children: ReactNode }) {
  const [pharmacist, setPharmacist] = useFlag('pharmacist')
  return (
    <>
      <header className="bar">
        <div className="wrap bar-in">
          <a className="brand" href="#/" aria-label="صيدليتي — الرئيسية"><Logo /><span>صيدليتي</span></a>
          <label className="switch" title="عرض مختصر للعمل في الصيدلية: بدائل أولاً وتصفية بالشكل والتوفر">
            <input type="checkbox" role="switch" checked={pharmacist} onChange={(e) => setPharmacist(e.target.checked)} />
            <span className="track" aria-hidden="true" />
            <span>وضع الصيدلي</span>
          </label>
        </div>
      </header>
      <main className={home ? '' : 'wrap page'}>{children}</main>
      <footer className="wrap foot">
        <p className="credit">إعداد الدكتورة الصيدلانية أسماء عبد الله علي</p>
        <p>المعلومات هنا للتثقيف، ولا تغني عن استشارة الطبيب أو الصيدلي.</p>
        <p><a href="#/editor">للصيدلاني المراجِع: إضافة الأدوية واعتمادها</a></p>
      </footer>
    </>
  )
}

/** The two-tone capsule that carries strength and form on every drug, like the print on a real pack. */
export function Capsule({ p }: { p: Product }) {
  return (
    <span className="capsule">
      {p.strength && <span className="cap-a"><Latin>{p.strength}</Latin></span>}
      <span className="cap-b">{FORMS[p.form] ?? p.form}</span>
    </span>
  )
}

export function Badges({ p, draft = true }: { p: Product; draft?: boolean }) {
  const a = p.availability[COUNTRY]
  return (
    <span className="badges">
      {p.madeIn === COUNTRY && <span className="badge local">صناعة فلسطينية</span>}
      {a === 'yes' && p.madeIn !== COUNTRY && <span className="badge avail">متوفر في فلسطين</span>}
      {a === 'no' && <span className="badge off">غير متوفر في فلسطين</span>}
      {draft && !p.reviewed && <span className="badge draft">قيد المراجعة</span>}
    </span>
  )
}

export function useBand(p: Product): CSSProperties {
  const { ing, cat } = useData()
  const color = cat.get(ing.get(p.ingredientIds[0])?.category ?? '')?.color ?? 'var(--green)'
  return { '--band': color } as CSSProperties
}

export function IngredientNames({ p }: { p: Product }) {
  const { ing } = useData()
  return <>{p.ingredientIds.map((id) => ing.get(id)?.ar ?? id).join(' + ')}</>
}

export function ProductRow({ p }: { p: Product }) {
  const band = useBand(p)
  return (
    <li>
      <a className="row" style={band} href={`#/drug/${encodeURIComponent(p.id)}`}>
        <span className="row-main">
          <span className="row-name"><Latin>{p.en}</Latin> <span className="row-ar">{p.ar}</span></span>
          <span className="row-sub"><IngredientNames p={p} />{p.company && <> — <Latin>{p.company}</Latin></>}</span>
          <Badges p={p} draft={false} />
        </span>
        <Capsule p={p} />
      </a>
    </li>
  )
}

export const ProductList = ({ items }: { items: Product[] }) => <ul className="rows">{items.map((p) => <ProductRow key={p.id} p={p} />)}</ul>

export function Draft({ what }: { what: string }) {
  return <p className="note draft-note">{what} قيد المراجعة: كُتبت كمسودة ولم يعتمدها صيدلي بعد.</p>
}

export function Back({ href = '#/', children = 'الرئيسية' }: { href?: string; children?: ReactNode }) {
  return <a className="back" href={href}>‹ {children}</a>
}
