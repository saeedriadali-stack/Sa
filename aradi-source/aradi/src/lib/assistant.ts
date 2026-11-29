import { KIND, KIND_PLURAL, agenda, bucketOf, docTitle, dueText, sourceLabel, statusOf, today, upcomingHearings } from './archive'
import { normalize } from './extract'
import { POSTING, isOpen, objectionEnds } from './office'
import { computeParcel, holdingsOfPerson } from './parcel'
import { fracText, percent } from './store'
import type { Db, Doc, DocKind, Parcel } from './types'

/** Something the user can tap after an answer. `do` changes data and is only ever run on an explicit tap. */
export interface Action { label: string; href?: string; do?: { type: 'replied'; docId: string } }
export interface Answer { text: string; actions: Action[]; go?: string }

const ONES: Record<string, number> = { صفر: 0, واحد: 1, واحده: 1, احدي: 1, اثنين: 2, اثنان: 2, اثنتين: 2, ثلاثه: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, ثمانيه: 8, ثماني: 8, ثمان: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10,
  عشرين: 20, عشرون: 20, ثلاثين: 30, ثلاثون: 30, اربعين: 40, اربعون: 40, خمسين: 50, خمسون: 50, ستين: 60, ستون: 60, سبعين: 70, سبعون: 70, ثمانين: 80, ثمانون: 80, تسعين: 90, تسعون: 90,
  مئه: 100, مائه: 100, ميه: 100, مئتين: 200, مائتين: 200, ميتين: 200, الف: 1000, الفين: 2000 }
const TEENS: Record<string, number> = { احد: 11, حداشر: 11, اثنا: 12, اثني: 12, اطناشر: 12 }

/** "خمسة وأربعين" → "45"; spoken numbers come back as words more often than digits. */
export function wordsToDigits(text: string): string {
  const tokens = normalize(text).replace(/ة/g, 'ه').split(/\s+/)
  const out: string[] = []
  for (let i = 0; i < tokens.length;) {
    let sum = 0, used = 0, j = i
    while (j < tokens.length) {
      // "واحد" starts with و itself; only strip a leading و when the word is not a number as it stands.
      const whole = ONES[tokens[j]] !== undefined || TEENS[tokens[j]] !== undefined
      const bare = whole ? tokens[j] : tokens[j].replace(/^و(?=.)/, '')
      const joined = j > i && !whole && tokens[j] !== bare
      let v = ONES[bare]
      if (v === undefined && TEENS[bare] !== undefined && /^عشره?$/.test(tokens[j + 1] ?? '')) { v = TEENS[bare]; j++ }
      else if (v !== undefined && v < 10 && /^عشره?$/.test(tokens[j + 1] ?? '') && !joined && used === 0) { v += 10; j++ }
      else if (v !== undefined && v < 10 && /^(مئه|مائه|ميه)$/.test(tokens[j + 1] ?? '')) { v *= 100; j++ }
      if (v === undefined || (used > 0 && !joined)) break
      sum += v; used++; j++
    }
    if (used) { out.push(String(sum)); i = j } else { out.push(tokens[i]); i++ }
  }
  return out.join(' ')
}

const PAGES: [RegExp, string, string][] = [
  [/رئيسيه|لوحه/, '', 'الرئيسية'], [/ارشيف/, 'archive', 'الأرشيف'], [/مواعيد|اجنده/, 'agenda', 'المواعيد'],
  [/احواض|معلق/, 'basins', 'الأحواض المعلّقة'], [/تقارير|تقرير/, 'reports', 'التقارير'], [/قطع|اراضي|ارث/, 'parcels', 'القطع والإرث'], [/اشخاص|ورثه/, 'people', 'الأشخاص'], [/اعدادات|نسخ/, 'settings', 'الإعدادات'], [/مطور/, 'developer', 'المطوّر'],
]
const KIND_WORD: [RegExp, DocKind][] = [[/مستعجل/, 'urgent'], [/اعتراض/, 'objection'], [/مشروحات/, 'annotation'], [/قرار/, 'decision']]
const STOP = new Set('ابحث عن في علي الي من ما ماذا هل كم اين وين شو افتح اعرض اعطني اريد بدي لي هات ورجيني حصه حصص يملك تملك ملك نصيب رقم القطعه قطعه الحوض حوض اعتراض الاعتراض كتاب الكتاب هو هي هذا هذه او و يا لو سمحت'.split(' '))

const docAction = (d: Doc): Action => ({ label: docTitle(d), href: '#/doc/' + d.id })
const parcelName = (p: Parcel) => `${p.locality || 'قطعة'} — حوض ${p.blockNo || '؟'} / قطعة ${p.parcelNo || '؟'}`
function listDocs(head: string, docs: Doc[], now: string, none: string): Answer {
  if (!docs.length) return { text: none, actions: [] }
  const lines = docs.slice(0, 6).map(d => { const st = statusOf(d, now); return `• ${docTitle(d)} — ${sourceLabel(d)}${st === 'replied' ? ' — تم الرد' : d.needsReply ? ` — ${dueText(d, now)}` : ''}` })
  return { text: `${head} (${docs.length}):\n${lines.join('\n')}${docs.length > 6 ? `\nو${docs.length - 6} أخرى.` : ''}`, actions: docs.slice(0, 6).map(docAction) }
}
function shares(db: Db, p: Parcel): string {
  const r = computeParcel(db, p)
  if (!r.holdings.length) return `${parcelName(p)}: لم تُدخل حصص بعد.`
  const name = (id: string) => db.persons.find(x => x.id === id)?.name ?? '؟'
  return `الحصص في ${parcelName(p)}:\n` + r.holdings.slice(0, 8).map(h => `• ${name(h.personId)}: ${fracText(h.share)} (${percent(h.share)})${h.unsettled ? ' — تركة غير محصورة' : ''}`).join('\n')
    + (r.holdings.length > 8 ? `\nو${r.holdings.length - 8} آخرون.` : '') + (r.warnings.length ? `\nتنبيهات: ${r.warnings.length}.` : '')
}

export const EXAMPLES = ['ما الكتب المتأخرة؟', 'جلسات هذا الأسبوع', 'اعتراض رقم 45/2026', 'حصص قطعة 23 حوض 11', 'ماذا تملك فاطمة؟', 'تم الرد على اعتراض 45/2026', 'الأحواض المعلّقة في عزون', 'افتح المواعيد', 'كم اعتراض عندي؟']

/** Answers from the data on this device by matching known phrasings; it does not understand free language. */
export function ask(db: Db, raw: string, now = today()): Answer {
  const q = wordsToDigits(raw).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!q) return { text: 'لم أسمع شيئاً. اكتب أو قل ما تبحث عنه.', actions: [] }
  const has = (re: RegExp) => re.test(q)
  const number = /(\d{1,6})\s*\/\s*(\d{2,4})/.exec(q)
  const block = /حوض\s*(?:رقم)?\s*(\d{1,5})/.exec(q)?.[1], parcelNo = /قطعه\s*(?:رقم)?\s*(\d{1,5})/.exec(q)?.[1]
  const kind = KIND_WORD.find(([re]) => re.test(q))?.[1]
  const ofKind = (list: Doc[]) => (kind ? list.filter(d => d.kind === kind) : list)

  if (has(/^(مساعده|ساعدني)|ماذا تستطيع|شو بتعمل|كيف استخدم/)) return { text: 'أبحث في القطع والأشخاص والكتب المؤرشفة، وأجيب عن المتأخر والمواعيد والحصص، وأفتح الصفحات. جرّب:\n' + EXAMPLES.map(e => '• ' + e).join('\n'), actions: [] }

  // "تم الرد على اعتراض 45/2026": never changes data by itself, only offers the button.
  if (has(/تم الرد علي|رديت علي|علم .*تم الرد/)) {
    const found = db.docs.filter(d => !d.replied && (number ? normalize(d.number ?? '').replace(/\s/g, '') === `${number[1]}/${number[2]}` : false))
    if (!found.length) return { text: number ? `لم أجد كتاباً غير مُجاب عنه برقم ${number[1]}/${number[2]}.` : 'اذكر رقم الكتاب، مثل: تم الرد على اعتراض 45/2026.', actions: [] }
    return { text: `هل أعلّم «${docTitle(found[0])}» بأنه تم الرد عليه اليوم؟ اضغط للتأكيد.`, actions: [{ label: `✔ نعم، تم الرد على ${docTitle(found[0])}`, do: { type: 'replied', docId: found[0].id } }, docAction(found[0])] }
  }

  if (number) {
    const key = `${number[1]}/${number[2]}`
    const docs = db.docs.filter(d => normalize(d.number ?? '').replace(/\s/g, '') === key)
    return listDocs(`الكتب برقم ${key}`, ofKind(docs).length ? ofKind(docs) : docs, now, `لا يوجد في الأرشيف كتاب برقم ${key}.`)
  }

  if (block || parcelNo) {
    const parcels = db.parcels.filter(p => (!block || p.blockNo === block) && (!parcelNo || p.parcelNo === parcelNo))
    const docs = db.docs.filter(d => (!block || d.blockNo === block) && (!parcelNo || d.parcelNo === parcelNo))
    const where = [parcelNo && `قطعة ${parcelNo}`, block && `حوض ${block}`].filter(Boolean).join(' ')
    if (!parcels.length && !docs.length) return { text: `لا توجد قطعة ولا كتب مسجّلة على ${where}.`, actions: [{ label: 'فتح القطع', href: '#/parcels' }] }
    const parts = parcels.slice(0, 3).map(p => (has(/حص|ملاك|مالك|ورث|نصيب/) || parcels.length === 1 ? shares(db, p) : `• ${parcelName(p)}`))
    if (docs.length) parts.push(listDocs(`كتب المحكمة على ${where}`, docs, now, '').text)
    return { text: parts.join('\n\n'), actions: [...parcels.slice(0, 3).map(p => ({ label: parcelName(p), href: '#/parcel/' + p.id })), ...docs.slice(0, 4).map(docAction)], go: parcels.length === 1 && has(/^افتح/) ? 'parcel/' + parcels[0].id : undefined }
  }

  if (has(/معلق|تعليق|علقت|تعلق/)) {
    const fold = (x: string) => normalize(x).replace(/ة/g, 'ه')
    const town = db.settings.localities.concat(db.postings.map(p => p.locality)).filter(Boolean).sort((a, b) => b.length - a.length).find(l => q.includes(fold(l)))
    const days = db.settings.postingDays
    const list = db.postings.filter(p => (!town || p.locality === town) && (!has(/مفتوح|ضمن المده|ساري/) || isOpen(p, days, now))).sort((a, b) => b.postedAt.localeCompare(a.postedAt))
    if (!list.length) return { text: `لا أحواض معلّقة مسجّلة${town ? ` في ${town}` : ''}.`, actions: [{ label: 'فتح الأحواض المعلّقة', href: '#/basins' }] }
    return { text: `الأحواض المعلّقة${town ? ` في ${town}` : ''} (${list.length}):\n` + list.slice(0, 8).map(p => `• ${p.locality} — حوض ${p.blockNo}${p.blockName ? ` (${p.blockName})` : ''} — ${POSTING[p.kind]} — عُلّق ${p.postedAt}${isOpen(p, days, now) ? ` — الاعتراض حتى ${objectionEnds(p, days)}` : ''}`).join('\n') + (list.length > 8 ? `\nو${list.length - 8} أخرى.` : ''), actions: [{ label: 'فتح الأحواض المعلّقة', href: '#/basins' }] }
  }
  if (has(/متاخر|فات موعد/)) return listDocs('المتأخرة عن الرد', ofKind(db.docs.filter(d => statusOf(d, now) === 'overdue')), now, 'لا كتب متأخرة عن الرد. 👌')
  if (has(/بانتظار|لم يرد|ما رديت|غير مجاب|يحتاج رد|بدها رد|ناقص رد/)) return listDocs('بانتظار الرد', ofKind(db.docs.filter(d => ['overdue', 'soon', 'pending'].includes(statusOf(d, now)))).sort((a, b) => (a.replyDue ?? '9').localeCompare(b.replyDue ?? '9')), now, 'لا كتب بانتظار الرد.')
  if (has(/تم الرد|مجاب|رديت عليها/)) return listDocs('تم الرد عليها', ofKind(db.docs.filter(d => d.replied)), now, 'لا كتب مسجَّل أنه تم الرد عليها.')
  if (has(/جلس/)) {
    const all = upcomingHearings(db, now)
    const list = has(/اليوم/) ? all.filter(d => d.nextHearing === now) : has(/اسبوع/) ? all.filter(d => bucketOf(d.nextHearing!, now) !== 'later') : all
    if (!list.length) return { text: 'لا جلسات قادمة مسجّلة في هذه المدة.', actions: [{ label: 'فتح المواعيد', href: '#/agenda' }] }
    return { text: `الجلسات القادمة (${list.length}):\n` + list.slice(0, 6).map(d => `• ${d.nextHearing} — ${docTitle(d)} — ${sourceLabel(d)}`).join('\n'), actions: [...list.slice(0, 6).map(docAction), { label: 'كل المواعيد', href: '#/agenda' }] }
  }
  if (has(/موعد|مواعيد/) && !has(/^(افتح|اذهب|روح)/)) {
    const items = agenda(db, now).filter(i => bucketOf(i.date, now) !== 'later')
    if (!items.length) return { text: 'لا مواعيد خلال سبعة أيام.', actions: [{ label: 'فتح المواعيد', href: '#/agenda' }] }
    return { text: `مواعيد حتى سبعة أيام (${items.length}):\n` + items.slice(0, 7).map(i => `• ${i.date} — ${i.what === 'reply' ? 'رد على' : 'جلسة'} ${docTitle(i.doc)}`).join('\n'), actions: [{ label: 'فتح المواعيد', href: '#/agenda' }] }
  }
  if (has(/^كم|عدد/)) {
    if (kind) return { text: `${KIND_PLURAL[kind]}: ${db.docs.filter(d => d.kind === kind).length}، منها بانتظار الرد ${db.docs.filter(d => d.kind === kind && ['overdue', 'soon', 'pending'].includes(statusOf(d, now))).length}.`, actions: [{ label: 'فتح الأرشيف', href: '#/archive' }] }
    return { text: `عندك ${db.parcels.length} قطعة، ${db.persons.length} شخص، و${db.docs.length} كتاب مؤرشف (${(Object.keys(KIND) as DocKind[]).map(k => `${KIND[k]}: ${db.docs.filter(d => d.kind === k).length}`).join('، ')}).`, actions: [] }
  }
  if (has(/^(افتح|اذهب|روح|ودني|خذني)/)) { const page = PAGES.find(([re]) => re.test(q)); if (page) return { text: `فتحت ${page[2]}.`, actions: [], go: page[1] } }

  // Free search: every remaining word must appear somewhere in the record.
  const words = q.split(' ').filter(w => w.length > 1 && !STOP.has(w.replace(/^ال/, '')) && !STOP.has(w))
  if (!words.length) return { text: 'لم أفهم الطلب. جرّب مثلاً:\n' + EXAMPLES.slice(0, 5).map(e => '• ' + e).join('\n'), actions: [] }
  const hit = (text: string) => { const t = normalize(text).replace(/ة/g, 'ه'); return words.every(w => t.includes(w)) }
  const people = db.persons.filter(p => hit(p.name))
  const parcels = db.parcels.filter(p => hit([p.governorate, p.locality, p.blockName, p.quarter, p.notes].join(' ')))
  const docs = ofKind(db.docs).filter(d => hit([docTitle(d), d.subject, d.parties, d.locality, d.notes, d.text].join(' ')))
  if (!people.length && !parcels.length && !docs.length) return { text: `لم أجد شيئاً عن «${words.join(' ')}».`, actions: [] }
  const parts: string[] = []; const actions: Action[] = []
  for (const person of people.slice(0, 3)) {
    const own = holdingsOfPerson(db, person.id)
    parts.push(own.length ? `${person.name} ${person.gender === 'f' ? 'تملك' : 'يملك'}:\n` + own.map(h => `• ${fracText(h.share)} (${percent(h.share)}) في ${parcelName(h.parcel)}`).join('\n') : `${person.name}: لا حصص حالية مسجّلة.`)
    actions.push(...own.slice(0, 2).map(h => ({ label: parcelName(h.parcel), href: '#/parcel/' + h.parcel.id })))
  }
  if (people.length > 3) parts.push(`و${people.length - 3} أشخاص آخرون بالاسم نفسه.`)
  if (parcels.length) { parts.push(`قطع (${parcels.length}):\n` + parcels.slice(0, 5).map(p => '• ' + parcelName(p)).join('\n')); actions.push(...parcels.slice(0, 5).map(p => ({ label: parcelName(p), href: '#/parcel/' + p.id }))) }
  if (docs.length) { const a = listDocs('كتب', docs, now, ''); parts.push(a.text); actions.push(...a.actions) }
  return { text: parts.join('\n\n'), actions: actions.slice(0, 8) }
}
