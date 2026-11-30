import type { CSSProperties, ReactNode } from 'react'
import { useUser } from './lib/auth'
import { applyUpdate, useUpdateReady } from './lib/updates'
import { useData, useFlag, useIdList } from './lib/store'
import { COUNTRY, FORMS, type Product } from './lib/types'

export const Latin = ({ children }: { children: ReactNode }) => <bdi dir="ltr" lang="en">{children}</bdi>

const ICONS: Record<string, string> = {
  analgesic: 'M10 4a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z M12 9v7',
  antibiotic: 'M4.5 13.5l9-9a4.2 4.2 0 0 1 6 6l-9 9a4.2 4.2 0 0 1-6-6z M9 9l6 6',
  cardio: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  lipid: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  blood: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z M12 11v5 M9.5 13.5h5',
  diabetes: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8.5 7h7v4h-7z M12 14.5v3',
  gi: 'M4 11h16a8 8 0 0 1-16 0z M9 7c0-1.5 1.5-1.5 1.5-3 M13.5 7c0-1.5 1.5-1.5 1.5-3',
  allergy: 'M12 3v18 M4.2 7.5l15.6 9 M19.8 7.5l-15.6 9',
  resp: 'M3 9h10a3 3 0 1 0-3-3 M3 13h15a3 3 0 1 1-3 3 M3 17h7',
  derm: 'M12 4l8 4-8 4-8-4z M4 12l8 4 8-4 M4 16l8 4 8-4',
  antifungal: 'M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z M9 12l2 2 4-4',
  neuro: 'M3 12h4l2-6 4 12 2-6h6',
  hormone: 'M4.5 12a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0 M12.5 12a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0',
  vitamin: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2',
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z',
  saved: 'M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14 M16 16l4.5 4.5',
  user: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M4 20c0-4 4-6 8-6s8 2 8 6',
  shop: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
}
export const Icon = ({ name, filled }: { name: string; filled?: boolean }) => (
  <svg className="icon" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name] ?? ICONS.antibiotic} />
  </svg>
)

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

export function Shell({ home, page, children }: { home: boolean; page?: string; children: ReactNode }) {
  const [pharmacist, setPharmacist] = useFlag('pharmacist')
  const saved = useIdList('saved')
  const user = useUser()
  const updateReady = useUpdateReady()
  const tab = !page ? 'home' : page.startsWith('symptom') || page === 'assistant' ? 'symptoms' : page === 'saved' ? 'saved' : page === 'search' ? 'search' : page === 'shop' ? 'shop' : ''
  return (
    <>
      <header className="bar">
        <div className="wrap bar-in">
          <a className="brand" href="#/" aria-label="صيدليتي — الرئيسية"><Logo /><span>صيدليتي</span></a>
          {user && <label className="switch" title="عرض مختصر للعمل في الصيدلية: بدائل أولاً وتصفية بالشكل والتوفر">
            <input type="checkbox" role="switch" checked={pharmacist} onChange={(e) => setPharmacist(e.target.checked)} />
            <span className="track" aria-hidden="true" />
            <span>وضع الصيدلي</span>
          </label>}
          <a className="me" href="#/account" aria-label={user ? `حسابي: ${user.name}` : 'تسجيل الدخول'}><Icon name="user" filled={!!user} />{user?.role === 'developer' && <b>مطوّر</b>}</a>
        </div>
      </header>
      <main key={page ?? 'home'} className={home ? 'view' : 'view wrap page'}>{children}</main>
      <footer className="wrap foot">
        <p>آخر تحديث للتطبيق: <bdi dir="ltr">{new Date(__BUILD_TIME__).toLocaleDateString('en-GB')}</bdi>. التحديثات تصلك تلقائياً.</p>
        <p className="credit">إعداد الدكتورة الصيدلانية أسماء عبد الله علي</p>
        <p>المعلومات هنا للتثقيف، ولا تغني عن استشارة الطبيب أو الصيدلي.</p>
        <p>{user?.role === 'developer' ? <a href="#/editor">المحرر: إضافة الأدوية وتعديلها واعتمادها</a> : <a href="#/account">{user ? 'حسابي' : 'تسجيل الدخول أو حساب جديد'}</a>}</p>
      </footer>
      {updateReady && (
        <div className="update-bar" role="status">
          <span>تحديث جديد جاهز.</span>
          <button className="primary" onClick={applyUpdate}>حدّث الآن</button>
        </div>
      )}
      {user && <nav className={pharmacist ? 'tabbar five' : 'tabbar'} aria-label="التنقل الرئيسي">
        <a href="#/" aria-current={tab === 'home' ? 'page' : undefined}><Icon name="home" filled={tab === 'home'} /><span>الرئيسية</span></a>
        <a href="#/search" aria-current={tab === 'search' ? 'page' : undefined}><Icon name="search" /><span>بحث</span></a>
        <a href="#/symptoms" aria-current={tab === 'symptoms' ? 'page' : undefined}><Icon name="cardio" filled={tab === 'symptoms'} /><span>الأعراض</span></a>
        <a href="#/saved" aria-current={tab === 'saved' ? 'page' : undefined}>
          <Icon name="saved" filled={tab === 'saved'} /><span>المحفوظة</span>
          {saved.ids.length > 0 && <b className="pip">{saved.ids.length}</b>}
        </a>
        {pharmacist && <a href="#/shop" aria-current={tab === 'shop' ? 'page' : undefined}><Icon name="shop" /><span>الإدارة</span></a>}
      </nav>}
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
