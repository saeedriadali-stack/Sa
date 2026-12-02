// Optional reading of scanned papers by Claude. Off unless the user enters their own Anthropic API key;
// when it is on, the file itself is sent to Anthropic, which is the one place this app sends data anywhere.
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { aiDouble, aiKey, aiLevel } from './aikey'
import { KIND, SOURCE } from './archive'
import { POSTING } from './office'
import type { Doc, DocKind, DocSource, Indicator, Posting, PostingKind } from './types'

/** The usual reader, and the most capable one for users who choose accuracy over cost. */
const MODELS = { standard: 'claude-opus-5-5', max: 'claude-fable-5-2' } as const
const model = () => MODELS[aiLevel()]
const client = () => new Anthropic({ apiKey: aiKey(), dangerouslyAllowBrowser: true })

// Every field is required by structured outputs, so "not found" is an empty string, never a guess.
const DocSchema = z.object({
  text: z.string(), kind: z.enum(['objection', 'annotation', 'decision', 'urgent', 'letter']), source: z.enum(['settlement', 'firstInstance', 'magistrate', 'other']),
  sourceName: z.string(), number: z.string(), date: z.string(), heldOn: z.string(), nextHearing: z.string(), replyBy: z.string(), beforeHearing: z.boolean(), requested: z.string(),
  subject: z.string(), parties: z.string(), locality: z.string(), blockNo: z.string(), parcelNo: z.string(),
  evidence: z.array(z.object({ field: z.enum(['date', 'heldOn', 'nextHearing', 'replyBy', 'number']), quote: z.string() })), doubts: z.string(),
})
const ReportSchema = z.object({ text: z.string(), office: z.string(), month: z.string(), values: z.array(z.object({ id: z.string(), value: z.number() })), notes: z.string() })
const PostSchema = z.object({ text: z.string(), rows: z.array(z.object({ locality: z.string(), blockNo: z.string(), blockName: z.string(), quarterNo: z.string(), quarter: z.string(), kind: z.enum(['rights', 'claims', 'announcement', 'other']), postedAt: z.string(), endsAt: z.string() })) })
const SeizureSchema = z.object({ text: z.string(), number: z.string(), date: z.string(), source: z.string(), people: z.array(z.object({ name: z.string(), idNo: z.string(), amount: z.string() })) })
export type AiSeizure = z.infer<typeof SeizureSchema>
const SplitSchema = z.object({ pages: z.array(z.object({ page: z.number(), firstLine: z.string(), role: z.enum(['start', 'continuation', 'attachment']), caseNumber: z.string() })) })
export type AiDoc = z.infer<typeof DocSchema>
const ReportsSchema = z.object({ reports: z.array(z.object({ office: z.string(), officeAsWritten: z.string(), month: z.string(), firstPage: z.number(), lastPage: z.number(),
  values: z.array(z.object({ id: z.string(), value: z.number() })), lists: z.array(z.object({ id: z.string(), rows: z.array(z.array(z.string())) })), extra: z.array(z.object({ label: z.string(), value: z.number() })), written: z.array(z.object({ label: z.string(), text: z.string() })), notes: z.string(), doubts: z.string() })) })
export type AiReports = z.infer<typeof ReportsSchema>
const TemplateSchema = z.object({ items: z.array(z.string()), cells: z.array(z.object({ label: z.string(), office: z.string(), table: z.number(), row: z.number(), col: z.number() })), remarks: z.string() })
export type AiTemplate = z.infer<typeof TemplateSchema>
const FillSchema = z.object({ cells: z.array(z.object({ table: z.number(), row: z.number(), col: z.number(), text: z.string() })), blanks: z.array(z.object({ find: z.string(), replace: z.string() })), remarks: z.string() })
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
/** The account behind the key has run out of paid credit: nothing is wrong with the key or the file. */
export const NO_CREDIT = 'رصيد حساب Anthropic المرتبط بالمفتاح لا يكفي، فلم يُقرأ شيء بالذكاء الاصطناعي. اشحن الرصيد من صفحة Plans & Billing في platform.claude.com ثم أعد المحاولة. المفتاح نفسه سليم.'
const noCredit = (e: unknown) => e instanceof Anthropic.APIError && /credit balance is too low|purchase credits/i.test(e.message)

function explain(e: unknown): Error {
  if (noCredit(e)) return new Error(NO_CREDIT)
  if (e instanceof Anthropic.AuthenticationError) return new Error('مفتاح الذكاء الاصطناعي غير صحيح أو أُلغي. راجعه في الإعدادات.')
  if (e instanceof Anthropic.PermissionDeniedError) return new Error('المفتاح لا يملك صلاحية استعمال هذا النموذج.')
  if (e instanceof Anthropic.RateLimitError) return new Error('تجاوزت حد الاستعمال المسموح للمفتاح الآن. انتظر قليلاً ثم أعد المحاولة.')
  if (e instanceof Anthropic.BadRequestError) return new Error('رفضت الخدمة الطلب: ' + e.message)
  if (e instanceof Anthropic.APIConnectionError) return new Error('تعذّر الاتصال بخدمة الذكاء الاصطناعي. القراءة بها تحتاج إنترنت.')
  if (e instanceof Anthropic.APIError) return new Error(`خطأ من خدمة الذكاء الاصطناعي (${e.status ?? '؟'}): ${e.message}`)
  return e instanceof Error ? e : new Error(String(e))
}

async function read<S extends z.ZodType>(file: File | string, schema: S, task: string): Promise<z.infer<S>> {
  if (!aiKey()) throw new Error('لم يُدخل مفتاح الذكاء الاصطناعي في الإعدادات.')
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: [typeof file === 'string' ? { type: 'text' as const, text: `<النص>\n${file}\n</النص>` } : await fileBlock(file), { type: 'text', text: task }] }]
  const base = { model: model(), max_tokens: 16000, system: SYSTEM, messages, thinking: { type: 'adaptive' as const } }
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
      if (!(e instanceof Anthropic.BadRequestError) || noCredit(e)) throw e
      // The fallback beta is not accepted for this key or request shape: send the plain request.
      return finish(await client().messages.parse({ ...base, output_config: { effort: 'high', format: zodOutputFormat(schema) } }))
    }
  } catch (e) { throw explain(e) }
}

/** Confirms the key works and that its account can pay for a reading, with one tiny request (a fraction of a cent). */
export async function testKey(): Promise<string> {
  try {
    const m = await client().models.retrieve(model())
    await client().messages.create({ model: model(), max_tokens: 16, messages: [{ role: 'user', content: 'أجب بكلمة: نعم' }] })
    return `المفتاح يعمل والرصيد متاح. النموذج: ${m.display_name}.`
  } catch (e) { throw explain(e) }
}

const iso = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined), text = (s: string) => s.trim() || undefined
const digits = (s: string) => (/^\d{1,6}$/.test(s.trim()) ? s.trim() : undefined)

const DOC_TASK = `هذا كتاب وارد إلى الدائرة من محكمة أو جهة رسمية. اقرأه كله أولاً، ثم استخرج بياناته.

النوع والجهة
kind: ${Object.entries(KIND).map(([k, v]) => `${k} = ${v}`).join('، ')}. اختر letter إن لم يكن من الأنواع الأخرى. الكتاب الذي يطلب «مشروحات» الدائرة هو annotation ولو ذُكر فيه اعتراض.
source: ${Object.entries(SOURCE).map(([k, v]) => `${k} = ${v}`).join('، ')}. sourceName: اسم الجهة كما هو مكتوب.
number: رقم الاعتراض أو الدعوى أو الطلب أو الكتاب كما هو مكتوب (مثل 45/2026).

التواريخ — في الكتاب الواحد عدة تواريخ بمعانٍ مختلفة، والخلط بينها هو أكثر الأخطاء ضرراً:
- date: تاريخ تحرير الكتاب نفسه (في رأسه أو عند التوقيع: «التاريخ»، «تحريراً في»).
- heldOn: تاريخ جلسة عُقدت فعلاً ويخبر عنها الكتاب. علامتها صيغة الماضي: «في الجلسة المنعقدة بتاريخ…»، «قررت المحكمة في جلسة يوم…»، «بتاريخ … تقرر». هذا ليس موعداً قادماً.
- nextHearing: موعد الجلسة القادمة التي لم تُعقد بعد. علامتها: «الجلسة المقررة بتاريخ…»، «موعد الجلسة القادمة»، «المعيَّنة ليوم…»، «تأجيل الدعوى إلى…»، «رفع الجلسة ليوم…».
- replyBy: آخر موعد صريح لتسليم الرد إن حدّده الكتاب بتاريخ («خلال مدة أقصاها حتى تاريخ…»). اتركه فارغاً إن لم يُذكر تاريخ صريح؛ لا تحسبه أنت.
- beforeHearing: true إن طلب الكتاب تزويد المحكمة بالرد أو المشروحات «قبل موعد الجلسة» أو قبل التاريخ المقرر.
مثال: «قررت المحكمة في جلستها المنعقدة بتاريخ 3/11/2026 مخاطبتكم لتزويدنا بمشروحاتكم قبل موعد الجلسة المقرر بتاريخ 24/11/2026» ← heldOn = 2026-11-03، nextHearing = 2026-11-24، beforeHearing = true، replyBy فارغ.
إن ذُكرت جلسة واحدة فقط فحدّد من صيغة الفعل وتاريخ الكتاب هل انعقدت أم ستنعقد؛ وإن لم يتبيّن فاترك الخانتين فارغتين واذكر ذلك في doubts.

المضمون
requested: ما المطلوب من الدائرة في سطر واحد (مثل: تزويد المحكمة بمشروحات حول القطعة 23 حوض 11).
subject: الموضوع في سطر واحد. parties: المعترض أو المستدعي والمعترض عليه بأسمائهم كما وردت.
locality: البلدة. blockNo و parcelNo: رقم الحوض ورقم القطعة بالأرقام فقط؛ إن ذُكر أكثر من قطعة فالأولى، واذكر الباقي في requested.

التحقق
evidence: لكل خانة ملأتها من date و heldOn و nextHearing و replyBy و number، انقل الجملة التي أخذتها منها حرفياً من الكتاب (حتى 20 كلمة).
doubts: ما لم تتبيّنه أو تردّدت فيه (ختم يغطي رقماً، خط يد غير واضح، تاريخان محتملان)، أو نص فارغ.`

/** Reads a court paper; with double reading on, a second pass re-checks every extracted field against the scan. */
export async function readDocument(file: File, onStep: (m: string) => void = () => {}): Promise<AiDoc> {
  const first = await read(file, DocSchema, DOC_TASK)
  if (!aiDouble()) return first
  onStep('مراجعة القراءة مرة ثانية…')
  const { text: _text, ...fields } = first
  try {
    const second = await read(file, DocSchema, `${DOC_TASK}

هذه قراءة أولى للكتاب نفسه أجراها قارئ آخر:
${JSON.stringify(fields, null, 1)}

مهمتك مراجعتها خانةً خانة مقابل صورة الكتاب، لا تأكيدها. أعد قراءة كل تاريخ ورقم رقماً رقماً من الصورة، وتحقق خصوصاً من: أن heldOn جلسة مضت و nextHearing جلسة قادمة ولم يُبدَّل أحدهما بالآخر، أن اليوم والشهر لم يُعكسا، وأن رقم الحوض ورقم القطعة لم يُبدَّلا. صحّح ما تجده خطأ، وأفرغ ما لا تسنده الصورة. أعد الخانات كلها بصيغتها النهائية، واجعل text نصاً فارغاً (النص منقول سابقاً). اذكر في doubts كل خانة غيّرتها ولماذا.`)
    return { ...second, text: first.text }
  } catch { return first } // The first reading stands if the review cannot be completed.
}

/** Only values that pass a format check reach the record; the rest stay for the user to fill. */
export function docFromAi(a: AiDoc): Partial<Doc> & { heldOn?: string; replyBy?: string; beforeHearing?: boolean } {
  let heldOn = iso(a.heldOn), nextHearing = iso(a.nextHearing)
  if (heldOn && nextHearing && heldOn >= nextHearing) heldOn = undefined // a held session cannot be after the coming one
  const LABEL = { date: 'تاريخ الكتاب', heldOn: 'الجلسة المنعقدة', nextHearing: 'الجلسة القادمة', replyBy: 'آخر موعد للرد', number: 'الرقم' }
  const evidence = [...a.evidence.filter(e => e.quote.trim()).map(e => `${LABEL[e.field]}: «${e.quote.trim()}»`), a.doubts.trim() ? `غير مؤكد: ${a.doubts.trim()}` : ''].filter(Boolean).join('\n')
  return { text: a.text, kind: a.kind as DocKind, source: a.source as DocSource, sourceName: text(a.sourceName), number: text(a.number), date: iso(a.date), heldOn, nextHearing, replyBy: iso(a.replyBy), beforeHearing: a.beforeHearing || undefined,
    requested: text(a.requested), subject: text(a.subject), parties: text(a.parties), locality: text(a.locality), blockNo: digits(a.blockNo), parcelNo: digits(a.parcelNo), evidence: evidence || undefined }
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

const REPORTS_TASK = (offices: string[], indicators: Indicator[], pages: number) => `هذا ملف من ${pages} صفحة فيه التقارير الشهرية لمكاتب التسوية: قد يكون تقرير مكتب واحد، أو تقارير المكاتب كلها مجموعة في ملف واحد، وكل تقرير في الغالب صفحتان على النموذج نفسه. اقرأ الصفحات كلها بالترتيب وأعد سطراً لكل تقرير.

حدود كل تقرير: التقرير يبدأ بصفحة تحمل اسم المكتب وشهر التقرير، وما بعدها حتى اسم مكتب آخر تتمة له. تشابه النموذج لا يعني أنها تقرير واحد؛ اقرأ اسم المكتب في رأس كل صفحة.
office: اسم المكتب مطابقاً حرفياً لأحد هذه: ${offices.join('، ')}. إن لم يكن أحدها فاتركه فارغاً. officeAsWritten: اسم المكتب كما هو مكتوب في التقرير.
month: شهر التقرير بصيغة YYYY-MM كما هو مكتوب في التقرير نفسه.
firstPage و lastPage: أول وآخر صفحة للتقرير في الملف (العدّ من 1 حسب ترتيب الصفحات).
values: لكل بند من البنود الرقمية التالية موجود في التقرير، أعد المعرّف id وقيمته الرقمية:
${indicators.filter(i => i.kind !== 'list').map(i => `- ${i.id}: ${i.label}`).join('\n') || '(لا بنود رقمية)'}
lists: البنود التالية ليست رقماً واحداً بل قائمة مدخلات (حوض وبلدته ومساحته مثلاً). لكل بند منها موجود في التقرير أعد المعرّف id و rows: مصفوفة لكل مدخل، خاناتها بترتيب أعمدة البند المذكورة بين القوسين بالضبط، وكل خانة نص كما هو مكتوب (الأرقام بالأرقام الغربية، والخانة غير المذكورة نص فارغ). مدخل لكل حوض: إن ذكر التقرير عدة أحواض في سطر واحد («الأحواض 12 و15 و20») فافصلها إلى مدخل لكل حوض، وإن ذُكرت مساحة إجمالية واحدة لها فضعها مع الأول واترك مساحة الباقي فارغة. «البلد» هو البلدة التي يقع فيها الحوض؛ إن لم تُذكر فهي بلدة المكتب صاحب التقرير. إن كتب المكتب «لا يوجد» أو ترك البند فارغاً فلا تُدرج البند.
${indicators.filter(i => i.kind === 'list').map(i => `- ${i.id}: ${i.label} [الأعمدة: ${(i.columns ?? []).join(' | ')}]`).join('\n') || '(لا بنود قوائم)'}
طابق البند بمعناه ولو اختلفت صياغته قليلاً (مثل «عدد القطع المنجزة خلال الشهر» مع «القطع المنجزة»). إن كان للبند رقم شهري ورقم تراكمي فخذ رقم الشهر. لا تُدرج بنداً غير موجود في التقرير أو رقمه غير مقروء، ولا تضع صفراً مكان خانة فارغة؛ الصفر المكتوب صراحةً يُدرج.
extra: كل بند رقمي آخر في التقرير لا يقابل أياً من البنود أعلاه: label اسمه كما هو مكتوب، و value قيمته. هذه بنود النموذج الحقيقي التي لم تُضف إلى الجدول بعد، فلا تهمل منها شيئاً. لا تُدرج هنا المجاميع التراكمية ولا أرقام الهواتف ولا التواريخ.
written: ما كتبه المكتب بالكلمات تحت عناوين النموذج غير الرقمية (مثل: الإنجازات، المعيقات، الاحتياجات، التوصيات، سير العمل): label العنوان كما هو، و text النص كما كتبه المكتب كاملاً دون تلخيص. لا تُدرج العناوين التي تُركت فارغة.
notes: الملاحظات العامة المكتوبة في التقرير إن لم تكن تحت عنوان مما سبق، أو نص فارغ.
doubts: الأرقام التي لم تتبيّنها أو تردّدت فيها (خط يد، ختم، شطب)، أو نص فارغ.
انقل الأرقام رقماً رقماً من الصورة بالأرقام الغربية؛ الرقم الخاطئ في تقرير رسمي أسوأ من الخانة الفارغة.`

/** Reads one office's report or all the offices' reports scanned together, with a second pass that re-checks every figure. */
export async function readReports(file: File, offices: string[], indicators: Indicator[], pages: number, onStep: (m: string) => void = () => {}): Promise<AiReports> {
  const task = REPORTS_TASK(offices, indicators, pages)
  const first = await read(file, ReportsSchema, task)
  if (!aiDouble() || !first.reports.length) return first
  onStep('مراجعة الأرقام مرة ثانية…')
  try {
    return await read(file, ReportsSchema, `${task}

هذه قراءة أولى للملف نفسه أجراها قارئ آخر:
${JSON.stringify(first.reports, null, 1)}

مهمتك مراجعتها مقابل الصور، لا تأكيدها. لكل تقرير: تحقق من اسم المكتب والشهر وحدود الصفحات، ثم أعد قراءة كل رقم من الصورة رقماً رقماً وقارنه، وتحقق أن كل رقم وُضع مع بنده لا مع البند الذي فوقه أو تحته، وأن أرقام مكتب لم تُنسب إلى مكتب آخر. صحّح ما تجده خطأ، وأضف ما فات من بنود، واحذف ما لا تسنده الصورة. أعد التقارير كلها بصيغتها النهائية، واذكر في doubts كل رقم غيّرته.`)
  } catch { return first } // The first reading stands if the review cannot be completed.
}

/** Only well-formed values reach the register; a report whose office or month is not understood is returned apart for the user to place. */
export function reportsFromAi(a: AiReports, offices: string[], indicators: Indicator[], pages: number) {
  return a.reports.map(r => {
    const values: Record<string, number> = {}
    for (const v of r.values) if (indicators.some(i => i.id === v.id) && Number.isFinite(v.value) && v.value >= 0) values[v.id] = v.value
    const lists: Record<string, string[][]> = {}
    for (const l of r.lists) { const ind = indicators.find(i => i.id === l.id && i.kind === 'list'); if (!ind) continue; const width = ind.columns?.length || 1
      const rows = l.rows.map(row => Array.from({ length: width }, (_, k) => String(row[k] ?? '').trim())).filter(row => row.some(Boolean)); if (rows.length) lists[l.id] = rows }
    const extra = r.extra.filter(e => e.label.trim() && Number.isFinite(e.value) && e.value >= 0).map(e => ({ label: e.label.trim(), value: e.value }))
    const span = Number.isInteger(r.firstPage) && Number.isInteger(r.lastPage) && r.firstPage >= 1 && r.lastPage >= r.firstPage && r.lastPage <= pages ? { firstPage: r.firstPage, lastPage: r.lastPage } : undefined
    const written = r.written.filter(w => w.label.trim() && w.text.trim()).map(w => ({ label: w.label.trim(), text: w.text.trim() }))
    return { office: offices.find(o => o === r.office.trim()), officeAsWritten: text(r.officeAsWritten), month: /^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) ? r.month : undefined, values, lists, extra, written, notes: text(r.notes), doubts: text(r.doubts), ...span }
  })
}

/** Reads one announcement or many: a photo, a PDF, or text copied from the department's Facebook page or the authority's website. */
export const readPosting = (source: File | string, localities: string[]) => read(source, PostSchema, `هذه إعلانات عن أعمال تسوية الأراضي: منشور أو عدة منشورات منسوخة من صفحة الدائرة على فيسبوك، أو نص منسوخ من موقع هيئة تسوية الأراضي بقوائمه وجداوله، أو صورة إعلان. قد يضم النص إعلانات عديدة وكلاماً لا علاقة له (تعليقات، تهانٍ، أخبار)؛ تجاهل ما ليس إعلان تسوية.

أعد سطراً لكل حوض ورد في إعلان، ولا تدمج حوضين في سطر. إن ذكر إعلان واحد عدة أحواض فلكل حوض سطره بتاريخ الإعلان نفسه.
locality: البلدة أو القرية. بلدات المحافظة المطلوبة هي: ${localities.join('، ')}. إن كانت البلدة إحداها فاكتبها مطابقة حرفياً للقائمة. تجاهل تماماً أحواض البلدات التي ليست في هذه القائمة (محافظات أخرى).
blockNo: رقم الحوض بالأرقام فقط. blockName: اسم الحوض إن ذُكر.
quarterNo: رقم الحي بالأرقام فقط إن ذُكر، و quarter: اسم الحي إن ذُكر؛ وإلا نص فارغ.
kind: ${Object.entries(POSTING).map(([k, v]) => `${k} = ${v}`).join('، ')}. «تعليق جدول الحقوق» هو rights.
postedAt: تاريخ تعليق الجدول إن نُصّ عليه، وإلا تاريخ نشر الإعلان. endsAt: آخر يوم لتقديم الاعتراضات إن ذُكر تاريخاً صريحاً، وإلا نص فارغ؛ لا تحسبه.
في خانة text ضع ملخصاً من سطر لكل إعلان استخرجت منه (البلدة، الأحواض، التاريخ).`)

export function postsFromAi(a: AiPost, fallbackDate: string): Omit<Posting, 'id' | 'source'>[] {
  return a.rows.flatMap(r => { const blockNo = digits(r.blockNo); const postedAt = iso(r.postedAt) ?? fallbackDate; const endsAt = iso(r.endsAt)
    return blockNo ? [{ locality: r.locality.trim(), blockNo, blockName: text(r.blockName), quarterNo: digits(r.quarterNo), quarter: text(r.quarter), kind: r.kind as PostingKind, postedAt, endsAt: endsAt && endsAt > postedAt ? endsAt : undefined }] : [] })
}

export const readSeizure = (file: File) => read(file, SeizureSchema, `هذا كتاب حجز (تحفظي أو تنفيذي) على أموال أو أملاك شخص أو أكثر، أو كتاب رفع حجز.
number: رقم الكتاب أو القضية التنفيذية كما هو مكتوب. date: تاريخ الكتاب. source: الجهة التي أصدرته كما هي مكتوبة (دائرة التنفيذ، المحكمة…).
people: سطر لكل شخص وقع عليه الحجز فقط (المحجوز عليه / المحكوم عليه / المدين)، لا طالب الحجز ولا الموظفين. name: الاسم كاملاً كما هو مكتوب. idNo: رقم الهوية بالأرقام فقط إن ذُكر. amount: المبلغ المحجوز لأجله مع عملته إن ذُكر.`)

export function seizuresFromAi(a: AiSeizure) {
  return { text: a.text, number: text(a.number), date: iso(a.date), source: text(a.source),
    people: a.people.flatMap(p => (p.name.trim().split(/\s+/).length >= 2 ? [{ name: p.name.trim(), idNo: /^\d{7,10}$/.test(p.idNo.trim()) ? p.idNo.trim() : undefined, amount: text(p.amount) }] : [])) }
}

/** What each page of a scan holding several papers is: the first page of a paper, more of the same paper, or an attachment to it. */
export const splitLetters = async (file: File, pages: number) => (await read(file, SplitSchema, `هذا ملف PDF من ${pages} صفحة مُسح ضوئياً دفعة واحدة، وقد يضم أكثر من ورقة قضائية: لوائح اعتراض، كتب مشروحات، قرارات، طلبات مستعجلة، وكل واحدة قد تتبعها مرفقاتها. مهمتك أن تصنّف كل صفحة، لا أن تستخرج بيانات الأوراق.

مرّ على الصفحات واحدة واحدة بترتيبها في الملف، من 1 إلى ${pages}، ولا تتخطَّ أي صفحة. لكل صفحة أعد:
page: رقمها حسب ترتيبها في الملف (لا الرقم المطبوع عليها).
firstLine: أول سطر مقروء فيها كما هو (حتى 12 كلمة)، أو وصف قصير إن كانت صورة أو مخططاً.
role:
- start: أول صفحة من ورقة جديدة. علاماتها: ترويسة محكمة أو جهة في أعلى الصفحة مع رقم وتاريخ؛ أو عنوان مثل «لائحة اعتراض»، «اعتراض رقم…»، «لدى محكمة تسوية قلقيلية الموقرة»؛ أو مخاطبة مثل «السيد مدير دائرة التسوية المحترم»؛ أو بداية قرار («قرار»، «باسم الشعب العربي الفلسطيني»)؛ وأسماء أطراف جديدة (المعترض / المعترض عليه / المستدعي).
- continuation: تتمة نص الورقة نفسها أو صفحة توقيعها وختمها.
- attachment: مرفق بالورقة التي قبله: صور قيود وسندات تسجيل، إخراج قيد، مخططات، حصر إرث، وكالات، هويات، محاضر، صور قرارات أو كتب قديمة يشير إليها.
caseNumber: رقم الاعتراض أو الدعوى أو الطلب الظاهر في هذه الصفحة كما هو مكتوب (مثل 45/2026)، أو نص فارغ إن لم يظهر فيها رقم.

قواعد الفصل:
- اعتراضان برقمين مختلفين أو بين أطراف مختلفة ورقتان منفصلتان، ولو كانا بالصيغة نفسها ومن المحامي نفسه وفي اليوم نفسه. تشابه الشكل ليس دليلاً على أنها ورقة واحدة؛ قارن الأرقام وأسماء الأطراف وأرقام القطع في كل صفحة تبدأ بعنوان.
- كتاب إحالة من المحكمة تتبعه لائحة الاعتراض التي يحيلها (الرقم نفسه) ورقة واحدة: صفحة الكتاب start وصفحات اللائحة attachment بالرقم نفسه.
- إن لم يتبيّن هل الصفحة بداية ورقة جديدة أم مرفق، فاجعلها attachment.
يجب أن تعيد ${pages} سطراً بالضبط، سطراً لكل صفحة.`)).pages

/**
 * Works out, from the text of the department's blank monthly report, which items it asks for and which empty cell takes each
 * item's figure for each office. The form is sent as text with every table cell's position, since it is a Word file.
 */
export const readTemplate = (outline: string, offices: string[]) => read(outline, TemplateSchema, `النص أعلاه هو نموذج التقرير الشهري الفارغ لدائرة التسوية، مستخرج من ملف Word: فقراته، وجداوله مع موضع كل خانة (جدول، صف، خانة — العدّ من 1) وما فيها، والخانة الفارغة مكتوب فيها <فارغة>.

المطلوب أمران:
items: كل بند رقمي يطلبه النموذج، باسمه كما هو مكتوب فيه وبترتيبه. البند هو ما يُكتب أمامه عدد (عدد القطع، عدد الاعتراضات، المساحة…). لا تُدرج: عناوين الأعمدة، أسماء المكاتب، التسلسل «م»، صف أو عمود «المجموع»، التوقيعات، التاريخ، ولا البنود النصية كالملاحظات. إن كان البند مقسّماً إلى فروع (مثل «الاعتراضات: واردة / منجزة») فاجعل كل فرع بنداً باسم يجمع الأصل والفرع («الاعتراضات الواردة»).
cells: لكل بند ولكل مكتب، الخانة الفارغة التي يُكتب فيها رقم ذلك البند لذلك المكتب: label اسم البند كما في items حرفياً، office اسم المكتب مطابقاً حرفياً لأحد هذه: ${offices.join('، ')}، و table و row و col موضع الخانة. وخانة مجموع البند (إن وُجدت) تُدرج بـ office نصاً فارغاً. إن كان النموذج لمكتب واحد أو بلا أعمدة مكاتب، فلكل بند خانة واحدة بـ office فارغ.
لا تُدرج إلا خانات مكتوب فيها <فارغة>، ولا تخمّن موضعاً: إن لم تتبيّن خانة بند فاتركها. تنبّه للخانات المدمجة: عدد الخانات يختلف من صف إلى صف، فاعتمد أرقام الخانات المكتوبة في كل صف لا موضعها الظاهر.
remarks: ما يلزم أن يعرفه المستخدم عن النموذج في سطر (مثل: بنود بلا خانات، أو مكاتب في القائمة ليست في النموذج)، أو نص فارغ.`)

/**
 * Completes the department's report form from the month's material: the form is given as text with its still-empty cells, and
 * the offices' figures and what each wrote are given as data. Returns what to write where; the caller checks every figure.
 */
export const planFill = (outline: string, data: unknown) => read(`${outline}\n\n<بيانات الشهر>\n${JSON.stringify(data, null, 1)}\n</بيانات الشهر>`, FillSchema, `النص أعلاه جزءان: نموذج التقرير الشهري للدائرة (ملف Word) بفقراته وجداوله وموضع كل خانة، والخانة التي ما زالت فارغة مكتوب فيها <فارغة>؛ ثم «بيانات الشهر»: الشهر، والدائرة، وأرقام كل مكتب لكل بند مع المجاميع، وما كتبه كل مكتب بالكلمات، وملاحظات الدائرة.

مهمتك أن تُكمل تعبئة النموذج ليصير هو تقرير الدائرة الجامع لتقارير المكاتب:
cells: لكل خانة <فارغة> تستطيع ملأها من البيانات، موضعها (table, row, col — العدّ من 1) وما يُكتب فيها.
- الخانة الرقمية: اكتب الرقم كما هو في البيانات بالضبط (رقم المكتب للبند، أو مجموع البند). لا تحسب رقماً جديداً ولا تقدّر؛ ما ليس في البيانات يبقى فارغاً. طابق البند بمعناه ولو اختلفت الصياغة بين النموذج والبيانات.
- الخانة النصية (إنجازات، معيقات، احتياجات، توصيات، ملاحظات، سير العمل): اجمع فيها ما كتبته المكاتب تحت العنوان نفسه أو ما يقابله، مرتباً ومنسوباً: اذكر اسم المكتب ثم ما كتبه، وادمج المتكرر بين المكاتب في جملة واحدة تذكرها. إن كانت الخانة لمكتب بعينه فاكتب نصه وحده. لا تُضف معلومة لم يكتبها مكتب ولا ملاحظات الدائرة إلا في خانة الملاحظات العامة.
- خانات التاريخ والشهر والسنة واسم الدائرة: من البيانات.
- لا تملأ خانات التوقيع والأختام والأسماء، ولا خانة ليست فارغة.
blanks: الفراغات المتروكة داخل الفقرات خارج الجداول (نقاط أو شرطات بعد «عن شهر» أو «التاريخ» مثلاً): find النص المراد استبداله كما هو مكتوب في النموذج حرفياً (النقاط نفسها)، و replace ما يُكتب مكانه. فقط حيث المعنى واضح.
remarks: ما بقي فارغاً في النموذج ولم تجد له مادة في البيانات، في سطر واحد، أو نص فارغ.`)
