import { useState, type CSSProperties } from 'react'
import { go } from '../lib/router'
import { useData } from '../lib/store'
import { Latin } from '../ui'

export function SearchBox({ initial = '', onChange, autoFocus }: { initial?: string; onChange?: (q: string) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState(initial)
  return (
    <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`) }}>
      <label className="sr" htmlFor="q">ابحث عن دواء</label>
      <input id="q" type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoFocus={autoFocus}
        placeholder="اسم الدواء أو المادة الفعالة" value={q}
        onChange={(e) => { setQ(e.target.value); onChange?.(e.target.value) }} />
      <button type="submit">ابحث</button>
    </form>
  )
}

export function Home() {
  const { categories, products, ingredients } = useData()
  const count = (catId: string) => ingredients.filter((i) => i.category === catId).length
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <h1>أي دواء تبحث عنه؟</h1>
          <p className="hero-sub">اكتب الاسم كما تعرفه، بالعربية أو الإنجليزية، وستجد مادته الفعالة وبدائله.</p>
          <SearchBox />
          <p className="tries">
            جرّب:
            {['أكامول', 'Augmentin', 'أوميبرازول', 'Trufen'].map((t) => (
              <a key={t} href={`#/search?q=${encodeURIComponent(t)}`}>{/[a-z]/i.test(t) ? <Latin>{t}</Latin> : t}</a>
            ))}
          </p>
        </div>
      </section>

      <div className="wrap page">
        <a className="symptom-door" href="#/symptoms">
          <span>
            <strong>بماذا تشعر؟</strong>
            <span>ابدأ من العَرَض: ما يناسبه بدون وصفة، ومتى يجب أن تراجع الطبيب.</span>
          </span>
          <span className="door-go" aria-hidden="true">‹</span>
        </a>

        <h2>تصفّح حسب التصنيف</h2>
        <ul className="shelf">
          {categories.map((c) => (
            <li key={c.id}>
              <a className="box-tile" style={{ '--band': c.color } as CSSProperties} href={`#/cat/${c.id}`}>
                <strong>{c.ar}</strong>
                <span>{count(c.id)} مادة فعالة</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="tally">في الدليل الآن {products.length} دواء و{ingredients.length} مادة فعالة، ويزداد مع كل مراجعة.</p>
      </div>
    </>
  )
}
