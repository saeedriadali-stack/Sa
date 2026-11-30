import { describe, expect, it } from 'vitest'
import ingredientsJson from '../data/ingredients.json'
import { looksLikeEmergency, readAnalysis } from '../src/lib/ai'
import type { Ingredient } from '../src/lib/types'

const ing = new Map((ingredientsJson as Ingredient[]).map((i) => [i.id, i]))

describe('AI assistant safeguards', () => {
  it('flags emergency wording before anything is sent, across spelling variants', () => {
    for (const t of ['عندي ألم في الصدر يمتد للذراع', 'الم بالصدر وتعرق', 'مش قادر أتنفس', 'أغمي على والدي', 'أفكر في الانتحار', 'تورّم اللسان بعد لدغة'])
      expect(looksLikeEmergency(t), t).toBe(true)
  })
  it('does not flag ordinary complaints', () => {
    for (const t of ['سعال جاف منذ ثلاثة أيام مع حرارة خفيفة', 'صداع خفيف وزكام', 'حرقة في المعدة بعد الأكل', ''])
      expect(looksLikeEmergency(t), t).toBe(false)
  })
  it('keeps only over-the-counter ingredients that exist in the directory', () => {
    const a = readAnalysis({ urgency: 'self_care', otcIngredientIds: ['paracetamol', 'amoxicillin', 'tramadol', 'made-up', 'ibuprofen'] }, ing)
    expect(a.otcIngredientIds).toEqual(['paracetamol'])
    expect(ing.get('amoxicillin')?.otc).toBe(false)
  })
  it('never suggests a medicine in an emergency', () => {
    expect(readAnalysis({ urgency: 'emergency', otcIngredientIds: ['paracetamol'] }, ing).otcIngredientIds).toEqual([])
  })
  it('survives a malformed or hostile response', () => {
    const a = readAnalysis({ urgency: 'whatever', possibilities: [{ name: 'أ' }, { nope: 1 }, null, 'x', { name: 'ب', likelihood: 'certain' }, { name: 'ج' }, { name: 'د' }, { name: 'ه' }], redFlags: 'x', questions: [1, 'س'] }, ing)
    expect(a.urgency).toBe('see_doctor')
    expect(a.possibilities.map((p) => p.name)).toEqual(['أ', 'ب', 'ج', 'د'])
    expect(a.possibilities[1].likelihood).toBe('low')
    expect(a.redFlags).toEqual([])
    expect(a.questions).toEqual(['س'])
    expect(readAnalysis(null, ing).possibilities).toEqual([])
  })
})
