// Reading the Land Authority's public pages of posted tables (www.pla.pna.ps): one page per governorate listing its
// settlement offices, and one page per office listing each posted schedule of rights with the day it was posted.
// No imports: the same file runs in the app, in the tests, and in the nightly job that collects the pages.

export interface AuthorityItem {
  /** The town the table is for: the one named in the title, else the office whose page lists it. */
  village: string; blockNo: string; blockName?: string; quarterNo?: string; quarter?: string
  postedAt: string; title: string; pdf: string; extra?: string
  /** The day the table's file was put on the site, read from the file's own name; the table cannot have been posted after it. */
  uploadedAt?: string
  /** The posting day as the site shows it, kept when it could not be right and `postedAt` holds the upload day instead. */
  siteDate?: string
  /** Why the posting day needs a look: the site shows a day after the file went up, or one long before it. */
  doubt?: 'after-upload' | 'long-before-upload'
}
/** The site's typed date and the file's upload day normally sit within weeks of each other. */
const LONG_BEFORE_DAYS = 120
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
/**
 * Checks a posting day typed on the site against the day its file was uploaded. A posting day after the upload is a typing slip
 * (a wrong year, most often), so the upload day stands in for it; one far earlier is kept but marked.
 */
export function checkPostingDay(site: string, pdf: string): Pick<AuthorityItem, 'postedAt' | 'uploadedAt' | 'siteDate' | 'doubt'> {
  const stamp = /-(1[5-9]\d{8})\.pdf$/i.exec(pdf); if (!stamp) return { postedAt: site }
  const up = Number(stamp[1]) * 1000, uploadedAt = dayOf(up), gap = Math.round((up - Date.parse(site + 'T00:00:00Z')) / 86400000)
  if (gap < -1) return { postedAt: uploadedAt, uploadedAt, siteDate: site, doubt: 'after-upload' }
  return gap > LONG_BEFORE_DAYS ? { postedAt: site, uploadedAt, doubt: 'long-before-upload' } : { postedAt: site, uploadedAt }
}
/** A line for the user about a posting day that needs checking; empty when there is nothing to say. */
export const doubtNote = (i: Pick<AuthorityItem, 'postedAt' | 'uploadedAt' | 'siteDate' | 'doubt'>) =>
  i.doubt === 'after-upload' ? `⚠ الموقع يذكر تاريخ التعليق ${i.siteDate}، وهو بعد رفع ملف الجدول (${i.uploadedAt})، فاعتُمد تاريخ الرفع. تحقق من التاريخ الصحيح.`
    : i.doubt === 'long-before-upload' ? `⚠ تاريخ التعليق على الموقع (${i.postedAt}) يسبق رفع ملف الجدول (${i.uploadedAt}) بمدة طويلة. تحقق منه.` : ''
export interface AuthorityFile { source: string; governorate: string; fetchedAt: string; items: AuthorityItem[] }

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim()
const digits = (s: string) => s.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660))

/** The offices of a governorate page: their page address and name. */
export function governorateVillages(html: string): { url: string; name: string }[] {
  const seen = new Map<string, string>()
  for (const m of html.matchAll(/<a\s[^>]*href="(https?:\/\/[^"]*\/Village\/\d+\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) { const name = text(/<h4>([\s\S]*?)<\/h4>/.exec(m[2])?.[1] ?? m[2]); if (name && !seen.has(m[1])) seen.set(m[1], name) }
  return [...seen].map(([url, name]) => ({ url, name }))
}
export const governorateName = (html: string) => text(/<h1>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '').replace(/^الأحواض المعلقة\s*-\s*/, '')

/**
 * What a table's title says: "جدول حقوق عزون حوض 24 حي 2", "جدول حقوق جيوس حوض قحوش 9 حي ابو سراج الشرقية 2",
 * "جدول حقوق جيوس حوض 2 حي 2 -قطع 58+59". Undefined when the title names no block number.
 */
export function parseTableTitle(raw: string, office = ''): { place: string; blockNo: string; blockName?: string; quarterNo?: string; quarter?: string; extra?: string } | undefined {
  const t = digits(text(raw))
  const TAIL = String.raw`(?:رقم\s*)?(\d{1,5})\s*(?:(?:ال)?حي\s*(?:(\D*?)\s*)?(?:رقم\s*)?(\d{1,4}))?\s*(.*)$`
  const name = (s?: string) => s?.replace(/\s*رقم$/, '').trim() || undefined
  let place = '', m: RegExpExecArray | null = null
  const head = /^(?:جدول|جداول)\s+(?:ال)?حقوق\s*(.*?)\s*(?:ال)?حوض\s*(.*)$/.exec(t)
  if (head) { place = head[1].trim(); m = new RegExp(String.raw`^(?:(\D*?)\s*)?` + TAIL).exec(head[2]) }
  else {
    // The word "حوض" left out: "جدول حقوق عزون 21 حي 3", "جدول حقوق الواد الاحمر رقم 9 حي 2". The name is the town if it is this office's, else the block's.
    m = new RegExp(String.raw`^(?:جدول|جداول)\s+(?:ال)?حقوق\s+(\D+?)\s*` + TAIL).exec(t)
    if (m && name(m[1]) === office.trim()) { place = office.trim(); m[1] = '' }
  }
  if (!m) return undefined
  let quarter = name(m[3]), extra = m[5].replace(/^[\s\-–—،,:]+/, '').trim() || undefined
  // "حي 3 بير حنون": the quarter's name written after its number.
  if (m[4] && !quarter && extra && !/^(?:قطع|قطعة|القطع|\d)/.test(extra)) { quarter = extra; extra = undefined }
  return { place, blockNo: m[2], blockName: name(m[1]), quarterNo: m[4], quarter, extra }
}

/** The schedules of rights listed on one office's page. Tables shown without a posting date (the oldest ones) are counted, not returned. */
export function villagePostings(html: string): { office: string; items: AuthorityItem[]; undated: number; unread: string[] } {
  const office = text(/<h5 class="work_village_h">\s*مكتب تسوية\s*-\s*([\s\S]*?)<\/h5>/.exec(html)?.[1] ?? '')
  // Only the cards under the "جداول الحقوق" heading; agreements, announcements and orders follow under their own headings.
  const start = html.search(/<h5 class="work_village_h">\s*جداول الحقوق\s*<\/h5>/); const items: AuthorityItem[] = []; const unread: string[] = []; let undated = 0
  if (start < 0) return { office, items, undated, unread }
  const next = html.slice(start + 10).search(/<h5 class="work_village_h">/); const part = html.slice(start, next < 0 ? undefined : start + 10 + next)
  for (const m of part.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const title = text(/<h4>([\s\S]*?)<\/h4>/.exec(m[2])?.[1] ?? ''); if (!title) continue
    const date = /(\d{4})-(\d{2})-(\d{2})/.exec(text(/<h6>([\s\S]*?)<\/h6>/.exec(m[2])?.[1] ?? ''))
    const p = parseTableTitle(title, office)
    if (!p) { unread.push(title); continue }
    if (!date) { undated++; continue }
    const pdf = m[1].replace(/ /g, '%20')
    items.push({ village: p.place || office, blockNo: p.blockNo, blockName: p.blockName, quarterNo: p.quarterNo, quarter: p.quarter, title, pdf, extra: p.extra, ...checkPostingDay(date[0], pdf) })
  }
  return { office, items, undated, unread }
}

/** One table, as told apart from another: same town, block, quarter and posting day. */
export const itemKey = (i: { village?: string; locality?: string; blockNo: string; quarterNo?: string; postedAt: string; extra?: string }) => [(i.village ?? i.locality ?? '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim(), i.blockNo, i.quarterNo ?? '', i.postedAt].join('|')

/** Where the app finds the collected file: the nightly job commits it beside the other public records of the developer's repository. */
export const AUTHORITY_PATH = 'aradi-users/pla-postings.json'
export const authorityUrl = (repo: string) => (repo.includes('/') ? `https://raw.githubusercontent.com/${repo}/main/${AUTHORITY_PATH}` : '')
export async function fetchAuthority(repo: string, get: typeof fetch = fetch): Promise<AuthorityFile> {
  const url = authorityUrl(repo); if (!url) throw new Error('هذه النسخة لم تُبنَ بمستودع، فلا مصدر لبيانات سلطة الأراضي.')
  let res: Response
  try { res = await get(`${url}?t=${Date.now()}`, { cache: 'no-store' }) } catch { throw new Error('تعذّر الاتصال. جلب بيانات سلطة الأراضي يحتاج إنترنت.') }
  if (res.status === 404) throw new Error('لم تُجمع بيانات سلطة الأراضي بعد. تُجمع مرة كل يوم؛ حاول لاحقاً.')
  if (!res.ok) throw new Error(`تعذّر جلب بيانات سلطة الأراضي (${res.status}).`)
  const f = await res.json() as Partial<AuthorityFile>
  if (!Array.isArray(f?.items)) throw new Error('ملف بيانات سلطة الأراضي غير مفهوم.')
  return { source: String(f.source ?? ''), governorate: String(f.governorate ?? ''), fetchedAt: String(f.fetchedAt ?? ''), items: f.items.filter(i => i && typeof i.blockNo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.postedAt ?? '') && typeof i.village === 'string') }
}
