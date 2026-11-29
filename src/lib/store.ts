import { useMemo, useSyncExternalStore } from 'react'
import categoriesJson from '../../data/categories.json'
import ingredientsJson from '../../data/ingredients.json'
import productsJson from '../../data/products.json'
import symptomsJson from '../../data/symptoms.json'
import { buildSearch } from './search'
import type { Category, Ingredient, Item, Kind, Product, Symptom } from './types'

// The single seam between the screens and where data lives. Today: bundled JSON plus the
// pharmacist's local edits. In phase two this file is replaced by a server-backed version.

type Edits = { [K in Kind]: Record<string, Item> }
const KEY = 'saydaliyati.edits.v1'
const base = {
  ingredients: ingredientsJson as Ingredient[],
  products: productsJson as Product[],
  symptoms: symptomsJson as Symptom[],
}
const KINDS: Kind[] = ['ingredients', 'products', 'symptoms']

export const storage = {
  get(k: string): string | null { try { return localStorage.getItem(k) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* private mode: edits last for the session only */ } },
}

function loadEdits(): Edits {
  const empty: Edits = { ingredients: {}, products: {}, symptoms: {} }
  try {
    const saved = JSON.parse(storage.get(KEY) ?? 'null')
    if (!saved) return empty
    for (const kind of KINDS) {
      const published = new Map((base[kind] as Item[]).map((x) => [x.id, JSON.stringify(x)]))
      for (const [id, item] of Object.entries<Item>(saved[kind] ?? {})) {
        // An edit that already matches the published data has been merged: drop it.
        if (published.get(id) !== JSON.stringify(item)) empty[kind][id] = item
      }
    }
  } catch { /* corrupt storage: start clean */ }
  return empty
}

function merged<T extends Item>(kind: Kind): T[] {
  const e = edits[kind] as Record<string, T>
  const seen = new Set<string>()
  const out = (base[kind] as unknown as T[]).map((x) => { seen.add(x.id); return e[x.id] ?? x })
  for (const [id, x] of Object.entries(e)) if (!seen.has(id)) out.push(x)
  return out
}

function build() {
  const ingredients = merged<Ingredient>('ingredients')
  const products = merged<Product>('products')
  const symptoms = merged<Symptom>('symptoms')
  const categories = categoriesJson as Category[]
  const ing = new Map(ingredients.map((x) => [x.id, x]))
  return {
    categories, ingredients, products, symptoms, ing,
    cat: new Map(categories.map((x) => [x.id, x])),
    prod: new Map(products.map((x) => [x.id, x])),
    search: buildSearch(products, ing),
    pending: KINDS.reduce((n, k) => n + Object.keys(edits[k]).length, 0),
  }
}
export type Data = ReturnType<typeof build>

let edits = loadEdits()
let snapshot = build()
const listeners = new Set<() => void>()
const changed = () => { storage.set(KEY, JSON.stringify(edits)); snapshot = build(); listeners.forEach((l) => l()) }

export function saveItem(kind: Kind, item: Item) { edits[kind][item.id] = item; changed() }
export function discardEdits() { edits = { ingredients: {}, products: {}, symptoms: {} }; changed() }
export function exportEdits(by?: string): string {
  return JSON.stringify({ app: 'saydaliyati', version: 1, exportedAt: new Date().toISOString(), by, edits }, null, 1)
}
export function useData(): Data {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => snapshot)
}

// Small on/off preferences kept on the device (pharmacist mode, review mode).
const flagListeners = new Set<() => void>()
export function useFlag(name: string): [boolean, (v: boolean) => void] {
  const k = `saydaliyati.${name}`
  const on = useSyncExternalStore((l) => { flagListeners.add(l); return () => flagListeners.delete(l) }, () => storage.get(k) === '1' || mem[k] === true)
  return [on, (v) => { mem[k] = v; storage.set(k, v ? '1' : '0'); flagListeners.forEach((l) => l()) }]
}
const mem: Record<string, boolean> = {}

// Short lists of product ids kept on the device: saved drugs and recently viewed.
const lists: Record<string, string> = {}
export function useIdList(name: string, max = 30) {
  const k = `saydaliyati.${name}`
  const raw = useSyncExternalStore((l) => { flagListeners.add(l); return () => flagListeners.delete(l) }, () => lists[k] ?? (lists[k] = storage.get(k) ?? '[]'))
  const ids = useMemo<string[]>(() => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : [] } catch { return [] } }, [raw])
  const write = (next: string[]) => { lists[k] = JSON.stringify(next.slice(0, max)); storage.set(k, lists[k]); flagListeners.forEach((l) => l()) }
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => write(ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids]),
    touch: (id: string) => { if (ids[0] !== id) write([id, ...ids.filter((x) => x !== id)]) },
  }
}
