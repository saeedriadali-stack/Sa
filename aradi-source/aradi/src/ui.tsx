import { useState, type ReactNode } from 'react'
import { fracText, percent, uid } from './lib/store'
import type { Frac } from './lib/frac'
import type { Gender } from './lib/types'
import { useStore } from './state'

export function Field({ label, children, wide, hint }: { label: string; children: ReactNode; wide?: boolean; hint?: string }) {
  return <label className={'field' + (wide ? ' wide' : '')}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

export function Section({ title, children, actions, note }: { title: string; children: ReactNode; actions?: ReactNode; note?: string }) {
  return <section className="card">
    <header><h2>{title}</h2>{actions && <div className="actions">{actions}</div>}</header>
    {note && <p className="muted">{note}</p>}
    {children}
  </section>
}

export function FracView({ f }: { f: Frac }) {
  if (f.d === 1n) return <span className="frac whole">{String(f.n)}</span>
  return <span className="frac" title={percent(f)}><b>{String(f.n)}</b><i>{String(f.d)}</i></span>
}
export const sharesOf = (f: Frac, base: bigint) => String((f.n * base) / f.d)
export { fracText, percent }

/** Pick an existing person or add a new one in place. Same names are allowed: people are told apart by record, not by name. */
export function PersonPicker({ value, onChange, gender = 'm', exclude = [] }: { value: string; onChange(id: string): void; gender?: Gender; exclude?: string[] }) {
  const { db, update } = useStore()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const commit = () => {
    const n = name.trim(); if (!n) { setAdding(false); return }
    const id = uid(); update(d => { d.persons.push({ id, name: n, gender }) }); onChange(id); setAdding(false); setName('')
  }
  if (adding) return <span className="inline">
    <input autoFocus value={name} placeholder="الاسم الكامل" onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setAdding(false) }} />
    <button type="button" className="btn small primary" onClick={commit}>إضافة</button>
    <button type="button" className="btn small" onClick={() => setAdding(false)}>إلغاء</button>
  </span>
  return <select value={value} onChange={e => (e.target.value === '+' ? setAdding(true) : onChange(e.target.value))}>
    <option value="">— اختر شخصاً —</option>
    {db.persons.filter(p => p.id === value || !exclude.includes(p.id)).map(p => <option key={p.id} value={p.id}>{p.name || 'بلا اسم'}</option>)}
    <option value="+">＋ شخص جديد…</option>
  </select>
}

export function Warnings({ list }: { list: string[] }) {
  if (!list.length) return null
  return <ul className="warnings">{list.map((w, i) => <li key={i}>{w}</li>)}</ul>
}

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
