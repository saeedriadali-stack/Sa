import { describe, expect, it } from 'vitest'
import categories from '../data/categories.json'
import ingredientsJson from '../data/ingredients.json'
import productsJson from '../data/products.json'
import symptomsJson from '../data/symptoms.json'
import { alternatives } from '../src/lib/alternatives'
import { buildSearch, normalize } from '../src/lib/search'
import { AREAS, FORMS, type Ingredient, type Product, type Symptom } from '../src/lib/types'

const ingredients = ingredientsJson as Ingredient[]
const products = productsJson as Product[]
const symptoms = symptomsJson as Symptom[]
const ing = new Map(ingredients.map((i) => [i.id, i]))

const make = (over: Partial<Product>): Product => ({
  id: 'x', en: 'X', ar: 'س', ingredientIds: ['paracetamol'], strength: '500 mg', form: 'tab',
  availability: { PS: 'unknown' }, reviewed: false, ...over,
})

describe('alternatives', () => {
  const target = make({ id: 't' })
  const all = [
    target,
    make({ id: 'unknown', en: 'B' }),
    make({ id: 'imported', en: 'C', availability: { PS: 'yes' } }),
    make({ id: 'local', en: 'D', madeIn: 'PS', availability: { PS: 'yes' } }),
    make({ id: 'gone', en: 'A', availability: { PS: 'no' } }),
    make({ id: 'syrup', form: 'syr', strength: '125 mg/5 ml', availability: { PS: 'yes' } }),
    make({ id: 'spaced', en: 'E', strength: '500mg', availability: { PS: 'yes' } }),
    make({ id: 'combo', ingredientIds: ['paracetamol', 'ibuprofen'] }),
    make({ id: 'other', ingredientIds: ['ibuprofen'] }),
  ]
  const { exact, sameIngredient } = alternatives(target, all)

  it('orders exact matches: Palestinian-made, imported and available, unknown, unavailable', () => {
    expect(exact.map((p) => p.id)).toEqual(['local', 'imported', 'spaced', 'unknown', 'gone'])
  })
  it('separates a different strength or form', () => {
    expect(sameIngredient.map((p) => p.id)).toEqual(['syrup'])
  })
  it('never offers a product with different ingredients, or the product itself', () => {
    const ids = [...exact, ...sameIngredient].map((p) => p.id)
    expect(ids).not.toContain('combo')
    expect(ids).not.toContain('other')
    expect(ids).not.toContain('t')
  })
  it('matches combination products only with the same combination', () => {
    const augmentin = products.find((p) => p.en === 'Augmentin')!
    const alt = alternatives(augmentin, products)
    expect([...alt.exact, ...alt.sameIngredient].every((p) => p.ingredientIds.length === 2)).toBe(true)
    expect(alt.sameIngredient.map((p) => p.en)).toContain('Augmentin Suspension')
  })
})

describe('search', () => {
  const search = buildSearch(products, ing)
  const names = (q: string) => search(q).map((p) => p.en)

  it('finds a brand in English and in Arabic', () => {
    expect(names('acamol')[0]).toBe('Acamol')
    expect(names('أكامول')[0]).toMatch(/^Acamol/)
  })
  it('ignores hamza and other Arabic spelling variants', () => {
    expect(normalize('أُوغمنتين')).toBe(normalize('اوغمنتين'))
    expect(names('اكامول')[0]).toMatch(/^Acamol/)
  })
  it('finds products by active ingredient in either language', () => {
    expect(names('paracetamol')).toEqual(expect.arrayContaining(['Acamol', 'Panadol', 'Otamol']))
    expect(names('باراسيتامول')).toContain('Dexamol')
  })
  it('tolerates a small typo', () => {
    expect(names('augmantin')).toContain('Augmentin')
  })
  it('returns nothing for one letter or nonsense', () => {
    expect(names('a')).toEqual([])
    expect(names('qqqqzzzz')).toEqual([])
  })
})

describe('data integrity', () => {
  const unique = (ids: string[]) => new Set(ids).size === ids.length
  const catIds = new Set(categories.map((c) => c.id))

  it('has unique ids everywhere', () => {
    for (const set of [categories, ingredients, products, symptoms]) expect(unique(set.map((x) => x.id))).toBe(true)
  })
  it('every ingredient has a known category and both names', () => {
    for (const i of ingredients) {
      expect(catIds.has(i.category), i.id).toBe(true)
      expect(i.en && i.ar, i.id).toBeTruthy()
    }
  })
  it('every product points at existing ingredients and uses a known form and availability', () => {
    for (const p of products) {
      expect(p.ingredientIds.length, p.id).toBeGreaterThan(0)
      for (const id of p.ingredientIds) expect(ing.has(id), `${p.id} -> ${id}`).toBe(true)
      expect(FORMS[p.form], p.id).toBeTruthy()
      expect(['yes', 'no', 'unknown'], p.id).toContain(p.availability.PS)
    }
  })
  it('symptoms only suggest existing over-the-counter ingredients and always carry red flags', () => {
    for (const s of symptoms) {
      expect(AREAS[s.area], s.id).toBeTruthy()
      expect(s.redFlags.length, s.id).toBeGreaterThan(0)
      for (const id of s.ingredientIds) expect(ing.get(id)?.otc, `${s.id} -> ${id}`).toBe(true)
    }
  })
})
