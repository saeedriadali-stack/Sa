import { COUNTRY, type Product } from './types'

const key = (p: Product) => [...p.ingredientIds].sort().join('+')
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '')

/** Lower is shown first: made in Palestine, then imported and available, then unknown, then unavailable. */
export function availabilityRank(p: Product): number {
  const a = p.availability[COUNTRY] ?? 'unknown'
  if (a === 'no') return 3
  if (p.madeIn === COUNTRY) return 0
  return a === 'yes' ? 1 : 2
}

const byRank = (a: Product, b: Product) => availabilityRank(a) - availabilityRank(b) || a.en.localeCompare(b.en)

/**
 * Alternatives are computed, never stored: every other product with exactly the same active ingredients.
 * `exact` also matches strength and form; `sameIngredient` differs in one of them.
 */
export function alternatives(product: Product, all: Product[]) {
  const k = key(product)
  const same = all.filter((p) => p.id !== product.id && key(p) === k)
  const isExact = (p: Product) => p.form === product.form && norm(p.strength) === norm(product.strength)
  return {
    exact: same.filter(isExact).sort(byRank),
    sameIngredient: same.filter((p) => !isExact(p)).sort(byRank),
  }
}
