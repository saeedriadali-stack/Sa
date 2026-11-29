import Fuse from 'fuse.js'
import { availabilityRank } from './alternatives'
import type { Ingredient, Product } from './types'

/** Fold Arabic spelling variants and diacritics so «اكامول» finds «أكامول». */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/\s+/g, ' ')
    .trim()
}

interface Row { product: Product; name: string; ingredient: string }

export function buildSearch(products: Product[], ing: Map<string, Ingredient>) {
  const rows: Row[] = products.map((product) => ({
    product,
    name: normalize(`${product.en} ${product.ar}`),
    ingredient: normalize(product.ingredientIds.map((id) => `${ing.get(id)?.en ?? ''} ${ing.get(id)?.ar ?? ''}`).join(' ')),
  }))
  const fuse = new Fuse(rows, {
    keys: [{ name: 'name', weight: 2 }, { name: 'ingredient', weight: 1 }],
    threshold: 0.3, ignoreLocation: true, minMatchCharLength: 2, includeScore: true,
  })
  return (query: string): Product[] => {
    const q = normalize(query)
    if (q.length < 2) return []
    return fuse
      .search(q)
      // Near-equal matches: prefer what a pharmacist in Palestine can actually hand over.
      .sort((a, b) => Math.round((a.score! - b.score!) * 10) || availabilityRank(a.item.product) - availabilityRank(b.item.product))
      .map((r) => r.item.product)
  }
}
