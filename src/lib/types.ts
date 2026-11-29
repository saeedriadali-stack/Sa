export type Availability = 'yes' | 'no' | 'unknown'

export interface Category { id: string; ar: string; color: string }

export interface Ingredient {
  id: string; en: string; ar: string; category: string; otc: boolean
  uses: string[]; sideEffects: string[]; warnings: string[]; reviewed: boolean
}

export interface Product {
  id: string; en: string; ar: string; ingredientIds: string[]; strength: string; form: string
  company?: string
  /** ISO country code of manufacture. 'PS' = made in Palestine. */
  madeIn?: string
  /** Per-country availability, so other countries can be added later. */
  availability: Record<string, Availability>
  price?: string
  reviewed: boolean
}

export interface Symptom {
  id: string; ar: string; area: string; ingredientIds: string[]
  advice: string[]; redFlags: string[]; reviewed: boolean
}

export type Kind = 'ingredients' | 'products' | 'symptoms'
export type Item = Ingredient | Product | Symptom

export const FORMS: Record<string, string> = {
  tab: 'أقراص', cap: 'كبسولات', syr: 'شراب', susp: 'معلّق', drops: 'نقط', gel: 'جل', cream: 'كريم',
  oint: 'مرهم', spray: 'بخاخ أنف', inh: 'بخاخ استنشاق', inj: 'حقن', supp: 'تحاميل', sachet: 'أكياس',
}

export const AREAS: Record<string, string> = {
  head: 'الرأس والأنف والحلق', chest: 'الصدر', stomach: 'البطن والهضم', skin: 'الجلد', general: 'عام',
}

export const COUNTRY = 'PS'
