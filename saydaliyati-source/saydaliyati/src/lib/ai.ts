import type { Data } from './store'

// The AI health assistant. The model runs on a small server (server/ai-worker) that holds the API key;
// this file only talks to that server. Without VITE_AI_ENDPOINT the assistant shows as not yet switched on.

export const AI_ENDPOINT: string = import.meta.env.VITE_AI_ENDPOINT ?? ''

export type Urgency = 'emergency' | 'see_doctor_soon' | 'see_doctor' | 'self_care'
export interface Possibility { name: string; likelihood: 'high' | 'medium' | 'low'; why: string }
export interface Analysis {
  urgency: Urgency; urgencyReason: string; possibilities: Possibility[]; redFlags: string[]
  otcIngredientIds: string[]; selfCare: string[]; questions: string[]; unclear: boolean
}
export interface AssistantInput { symptoms: string; age?: string; sex?: string; duration?: string; pregnancy?: string; conditions?: string }

const fold = (s: string) => s.replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')

// Phrases that mean "do not wait for an analysis". Checked on the device before anything is sent,
// so the warning appears instantly and even when offline. Deliberately broad: a false alarm costs little.
const EMERGENCY = [
  'الم في الصدر', 'الم بالصدر', 'الم صدر', 'وجع في الصدر', 'وجع بالصدر', 'ضغط على الصدر', 'ضيق نفس شديد', 'ضيق تنفس شديد',
  'لا استطيع التنفس', 'مش قادر اتنفس', 'مش قادره اتنفس', 'صعوبه شديده في التنفس', 'اختناق', 'فقدان الوعي', 'فقد الوعي', 'اغمي', 'اغماء',
  'تشنج', 'شلل', 'خدر في نصف', 'ثقل في الكلام', 'تلعثم مفاجئ', 'ارتخاء الوجه', 'انحراف الفم', 'نزيف شديد', 'نزف شديد', 'نزيف لا يتوقف',
  'تقيؤ دم', 'قيء دموي', 'براز اسود', 'تورم اللسان', 'تورم الشفتين', 'تورم الوجه', 'انتحار', 'انتحر', 'اؤذي نفسي', 'ايذاء نفسي',
  'انهاء حياتي', 'جرعه زائده', 'ابتلع', 'تسمم', 'لدغه افعي', 'لدغه عقرب', 'صداع مفاجئ شديد', 'اسوا صداع',
].map(fold)

export function looksLikeEmergency(text: string): boolean {
  const t = fold(text.toLowerCase())
  return EMERGENCY.some((p) => t.includes(p))
}

const strings = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, max) : []

/** Never trust the wire: keep only well-formed fields, and only over-the-counter ingredients that exist in the directory. */
export function readAnalysis(raw: unknown, ing: Data['ing']): Analysis {
  const r = (raw ?? {}) as Record<string, unknown>
  const urgency: Urgency = (['emergency', 'see_doctor_soon', 'see_doctor', 'self_care'] as const).find((u) => u === r.urgency) ?? 'see_doctor'
  const possibilities = (Array.isArray(r.possibilities) ? r.possibilities : [])
    .map((p) => p as Record<string, unknown>)
    .filter((p) => typeof p?.name === 'string' && p.name.trim() !== '')
    .slice(0, 4)
    .map((p): Possibility => ({
      name: String(p.name), why: typeof p.why === 'string' ? p.why : '',
      likelihood: (['high', 'medium', 'low'] as const).find((l) => l === p.likelihood) ?? 'low',
    }))
  return {
    urgency, possibilities,
    urgencyReason: typeof r.urgencyReason === 'string' ? r.urgencyReason : '',
    redFlags: strings(r.redFlags, 8), selfCare: strings(r.selfCare, 8), questions: strings(r.questions, 3),
    otcIngredientIds: urgency === 'emergency' ? [] : strings(r.otcIngredientIds, 3).filter((id) => ing.get(id)?.otc === true),
    unclear: r.unclear === true,
  }
}

export class AssistantError extends Error {}

export async function analyze(input: AssistantInput, data: Data): Promise<Analysis> {
  const otc = data.ingredients.filter((i) => i.otc).map((i) => ({ id: i.id, name: `${i.ar} (${i.en})` }))
  let res: Response
  try {
    res = await fetch(AI_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...input, otc }) })
  } catch {
    throw new AssistantError('تعذّر الاتصال بالمساعد. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.')
  }
  if (res.status === 429) throw new AssistantError('المساعد مشغول الآن. أعد المحاولة بعد دقيقة.')
  if (!res.ok) throw new AssistantError('المساعد غير متاح الآن. أعد المحاولة لاحقاً، وإن كانت حالتك مقلقة فراجع الطبيب أو الصيدلي.')
  const json = (await res.json()) as Record<string, unknown>
  if (json.declined) throw new AssistantError('لم يستطع المساعد تحليل هذا الوصف. صف الأعراض بكلمات أخرى، أو راجع الطبيب أو الصيدلي.')
  return readAnalysis(json, data.ing)
}
