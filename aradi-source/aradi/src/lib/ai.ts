// Optional reading of scanned papers by Claude. Off unless the user enters their own Anthropic API key;
// when it is on, the file itself is sent to Anthropic, which is the one place this app sends data anywhere.
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { aiKey } from './aikey'
import { KIND, SOURCE } from './archive'
import { POSTING } from './office'
import type { Doc, DocKind, DocSource, Indicator, Posting, PostingKind } from './types'

const MODEL = 'claude-opus-5-5'
const client = () => new Anthropic({ apiKey: aiKey(), dangerouslyAllowBrowser: true })

// Every field is required by structured outputs, so "not found" is an empty string, never a guess.
const DocSchema = z.object({
  text: z.string(), kind: z.enum(['objection', 'annotation', 'decision', 'urgent', 'letter']), source: z.enum(['settlement', 'firstInstance', 'magistrate', 'other']),
  sourceName: z.string(), number: z.string(), date: z.string(), nextHearing: z.string(), subject: z.string(), parties: z.string(), locality: z.string(), blockNo: z.string(), parcelNo: z.string(),
})
const ReportSchema = z.object({ text: z.string(), office: z.string(), month: z.string(), values: z.array(z.object({ id: z.string(), value: z.number() })), notes: z.string() })
const PostSchema = z.object({ text: z.string(), rows: z.array(z.object({ locality: z.string(), blockNo: z.string(), blockName: z.string(), kind: z.enum(['rights', 'claims', 'announcement', 'other']), postedAt: z.string() })) })
const SeizureSchema = z.object({ text: z.string(), number: z.string(), date: z.string(), source: z.string(), people: z.array(z.object({ name: z.string(), idNo: z.string(), amount: z.string() })) })
export type AiSeizure = z.infer<typeof SeizureSchema>
export type AiDoc = z.infer<typeof DocSchema>
export type AiReport = z.infer<typeof ReportSchema>
export type AiPost = z.infer<typeof PostSchema>

const SYSTEM = `أنت تقرأ وثائق ممسوحة ضوئياً لدائرة تسوية أراضي محافظة قلقيلية في فلسطين: كتب المحاكم (محكمة تسوية قلقيلية، محكمة بداية قلقيلية، محكمة صلح قلقيلية)، إعلانات تعليق جداول الحقوق، وتقارير المكاتب الشهرية. ما تستخرجه يُحفظ في سجلات رسمية ويراجعه موظف، ثم تُبنى عليه مواعيد الرد على المحاكم وإحصائيات الدائرة، فالخطأ الصامت أسوأ من الخانة الفارغة.

انقل ما هو مكتوب كما هو. إن كان رقم أو اسم أو تاريخ غير واضح في الصورة أو غير موجود، فاترك خانته نصاً فارغاً ولا تستنتجه من السياق. اكتب الأرقام بالأرقام الغربية (0-9). اكتب التواريخ بصيغة YYYY-MM-DD؛ التواريخ في هذه الوثائق مكتوبة يوم/شهر/سنة. في خانة text انقل نص الوثيقة كاملاً بترتيب قراءته إن كانت حتى خمس صفحات، وإن كانت أطول فانقل أول صفحتين ثم لخّص الباقي في فقرة تبدأ بكلمة «ملخص:».`

const b64 = (blob: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] ?? ''); r.onerror = () => reject(r.error); r.readAsDataURL(blob) })
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
type ImageType = (typeof IMAGE_TYPES)[number]

/** Images the API cannot take as they are (other formats, or very large scans) are redrawn as JPEG no wider than 2400px. */
async function asImage(file: Blob): Promise<{ type: ImageType; data: string }> {
  if ((IMAGE_TYPES as readonly string[]).includes(file.type) && file.size < 4_000_000) return { type: file.type as ImageType, data: await b64(file) }
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(x => (x ? resolve(x) : reject(new Error('تعذّر تجهيز الصورة'))), 'image/jpeg', 0.9))
  return { type: 'image/jpeg', data: await b64(blob) }
}

async function fileBlock(file: File): Promise<Anthropic.DocumentBlockParam | Anthropic.ImageBlockParam> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > 30_000_000) throw new Error('ملف PDF أكبر من 30 م.ب؛ قسّمه أو صغّره ثم أعد المحاولة.')
    return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await b64(file) } }
  }
  if (!file.type.startsWith('image/')) throw new Error('نوع الملف غير مدعوم للقراءة. المدعوم: PDF والصور.')
  const img = await asImage(file)
  return { type: 'image', source: { type: 'base64', media_type: img.type, data: img.data } }
}

/** A message the user can act on, for each way the request can fail. */
function explain(e: unknown): Error {
  if (e instanceof Anthropic.AuthenticationError) return new Error('مفتاح الذكاء الاصطناعي غير صحيح أو أُلغي. راجعه في الإعدادات.')
  if (e instanceof Anthropic.PermissionDeniedError) return new Error('المفتاح لا يملك صلاحية استعمال هذا النموذج.')
  if (e instanceof Anthropic.RateLimitError) return new Error('تجاوزت حد الاستعمال المسموح للمفتاح الآن. انتظر قليلاً ثم أعد المحاولة.')
  if (e instanceof Anthropic.BadRequestError) return new Error('رفضت الخدمة الطلب: ' + e.message)
  if (e instanceof Anthropic.APIConnectionError) return new Error('تعذّر الاتصال بخدمة الذكاء الاصطناعي. القراءة بها تحتاج إنترنت.')
  if (e instanceof Anthropic.APIError) return new Error(`خطأ من خدمة الذكاء الاصطناعي (${e.status ?? '؟'}): ${e.message}`)
  return e instanceof Error ? e : new Error(String(e))
}

async function read<S extends z.ZodType>(file: File, schema: S, task: string): Promise<z.infer<S>> {
  if (!aiKey()) throw new Error('لم يُدخل مفتاح الذكاء الاصطناعي في الإعدادات.')
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: [await fileBlock(file), { type: 'text', text: task }] }]
  const base = { model: MODEL, max_tokens: 16000, system: SYSTEM, messages, thinking: { type: 'adaptive' as const } }
  const finish = (r: { stop_reason: string | null; parsed_output: z.infer<S> | null }) => {
    if (r.stop_reason === 'refusal') throw new Error('امتنعت الخدمة عن قراءة هذا الملف.')
    if (r.stop_reason === 'max_tokens') throw new Error('الملف أطول من أن يُقرأ دفعة واحدة. قسّمه إلى ملفات أصغر.')
    if (!r.parsed_output) throw new Error('عاد الرد بصيغة غير مفهومة. أعد المحاولة.')
    return r.parsed_output
  }
  try {
    try {
      // If a safety classifier declines the request, the API re-runs it once on a fallback model instead of returning nothing.
      return finish(await client().beta.messages.parse({ ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'high', format: betaZodOutputFormat(schema) } }))
    } catch (e) {
      if (!(e instanceof Anthropic.BadRequestError)) throw e
      // The fallback beta is not accepted for this key or request shape: send the plain request.
      return finish(await client().messages.parse({ ...base, output_config: { effort: 'high', format: zodOutputFormat(schema) } }))
    }
  } catch (e) { throw explain(e) }
}

/** Confirms the key works without spending tokens. */
export async function testKey(): Promise<string> {
  try { const m = await client().models.retrieve(MODEL); return `المفتاح يعمل. النموذج: ${m.display_name}.` } catch (e) { throw explain(e) }
}

const iso = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined), text = (s: string) => s.trim() || undefined
const digits = (s: string) => (/^\d{1,6}$/.test(s.trim()) ? s.trim() : undefined)

export const readDocument = (file: File) => read(file, DocSchema, `هذا كتاب وارد إلى الدائرة. استخرج بياناته.
kind: ${Object.entries(KIND).map(([k, v]) => `${k} = ${v}`).join('، ')}. اختر letter إن لم يكن من الأنواع الأخرى.
source: ${Object.entries(SOURCE).map(([k, v]) => `${k} = ${v}`).join('، ')}. sourceName: اسم الجهة كما هو مكتوب.
number: رقم الاعتراض أو الدعوى أو الطلب أو الكتاب كما هو مكتوب (مثل 45/2026). date: تاريخ الكتاب. nextHearing: موعد الجلسة القادمة المعيَّنة إن ذُكر.
subject: الموضوع في سطر واحد. parties: المعترض أو المستدعي والمعترض عليه. locality: البلدة. blockNo و parcelNo: رقم الحوض ورقم القطعة بالأرقام فقط.`)

/** Only values that pass a format check reach the record; the rest stay for the user to fill. */
export function docFromAi(a: AiDoc): Partial<Doc> {
  return { text: a.text, kind: a.kind as DocKind, source: a.source as DocSource, sourceName: text(a.sourceName), number: text(a.number), date: iso(a.date), nextHearing: iso(a.nextHearing),
    subject: text(a.subject), parties: text(a.parties), locality: text(a.locality), blockNo: digits(a.blockNo), parcelNo: digits(a.parcelNo) }
}

export const readReport = (file: File, offices: string[], indicators: Indicator[]) => read(file, ReportSchema, `هذا تقرير شهري لأحد مكاتب التسوية.
office: اسم المكتب مطابقاً حرفياً لأحد هذه: ${offices.join('، ')}. إن لم يكن أحدها فاتركه فارغاً.
month: شهر التقرير بصيغة YYYY-MM.
values: لكل بند من البنود التالية موجود في التقرير، أعد المعرّف id وقيمته الرقمية. لا تُدرج بنداً غير موجود في التقرير أو قيمته غير واضحة.
${indicators.map(i => `- ${i.id}: ${i.label}`).join('\n')}
notes: أي ملاحظات مكتوبة في التقرير، أو نص فارغ.`)

export function reportFromAi(a: AiReport, offices: string[], indicators: Indicator[]) {
  const values: Record<string, number> = {}
  for (const v of a.values) if (indicators.some(i => i.id === v.id) && Number.isFinite(v.value) && v.value >= 0) values[v.id] = v.value
  return { text: a.text, office: offices.find(o => o === a.office.trim()), month: /^\d{4}-(0[1-9]|1[0-2])$/.test(a.month) ? a.month : undefined, values, notes: text(a.notes) }
}

export const readPosting = (file: File, localities: string[]) => read(file, PostSchema, `هذا إعلان عن تعليق جداول أو عن أعمال تسوية. أعد سطراً لكل حوض مذكور.
locality: البلدة، ويفضَّل مطابقتها لإحدى هذه إن كانت هي المقصودة: ${localities.join('، ')}.
blockNo: رقم الحوض بالأرقام فقط. blockName: اسم الحوض إن ذُكر. postedAt: تاريخ التعليق أو تاريخ الإعلان.
kind: ${Object.entries(POSTING).map(([k, v]) => `${k} = ${v}`).join('، ')}.`)

export function postsFromAi(a: AiPost, fallbackDate: string): Omit<Posting, 'id' | 'source'>[] {
  return a.rows.flatMap(r => { const blockNo = digits(r.blockNo); return blockNo ? [{ locality: r.locality.trim(), blockNo, blockName: text(r.blockName), kind: r.kind as PostingKind, postedAt: iso(r.postedAt) ?? fallbackDate }] : [] })
}

export const readSeizure = (file: File) => read(file, SeizureSchema, `هذا كتاب حجز (تحفظي أو تنفيذي) على أموال أو أملاك شخص أو أكثر، أو كتاب رفع حجز.
number: رقم الكتاب أو القضية التنفيذية كما هو مكتوب. date: تاريخ الكتاب. source: الجهة التي أصدرته كما هي مكتوبة (دائرة التنفيذ، المحكمة…).
people: سطر لكل شخص وقع عليه الحجز فقط (المحجوز عليه / المحكوم عليه / المدين)، لا طالب الحجز ولا الموظفين. name: الاسم كاملاً كما هو مكتوب. idNo: رقم الهوية بالأرقام فقط إن ذُكر. amount: المبلغ المحجوز لأجله مع عملته إن ذُكر.`)

export function seizuresFromAi(a: AiSeizure) {
  return { text: a.text, number: text(a.number), date: iso(a.date), source: text(a.source),
    people: a.people.flatMap(p => (p.name.trim().split(/\s+/).length >= 2 ? [{ name: p.name.trim(), idNo: /^\d{7,10}$/.test(p.idNo.trim()) ? p.idNo.trim() : undefined, amount: text(p.amount) }] : [])) }
}
