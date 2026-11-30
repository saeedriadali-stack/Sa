// The department's Facebook page posts, collected twice a day by a job that reads them through Facebook's own API with the
// page admin's token, and turned here into rows of the posted-blocks register.
import { parsePost } from './office'
import type { Posting } from './types'

export interface FbPost { id: string; message: string; createdAt: string; url: string; picture?: string }
export interface FbFile { page: string; fetchedAt: string; posts: FbPost[]; problem?: string }
export const FB_PATH = 'aradi-users/fb-posts.json'

export const FB_PROBLEM: Record<string, string> = {
  'no-token': 'لم يُربط التطبيق بصفحة الفيسبوك بعد: مدير الصفحة لم يضف رمزها (FB_PAGE_TOKEN) في إعدادات المستودع.',
  'token-expired': 'انتهت صلاحية رمز صفحة الفيسبوك. على مدير الصفحة إنشاء رمز جديد ووضعه مكان القديم.',
  'token-permission': 'رمز صفحة الفيسبوك لا يملك إذن قراءة المنشورات. أنشئه من جديد مع الأذونات المطلوبة.',
  'token-refused': 'رفض فيسبوك رمز الصفحة. تحقق منه أو أنشئ رمزاً جديداً.',
}

export async function fetchFbPosts(repo: string, get: typeof fetch = fetch): Promise<FbFile> {
  if (!repo.includes('/')) throw new Error('هذه النسخة لم تُبنَ بمستودع، فلا مصدر لمنشورات الصفحة.')
  let res: Response
  try { res = await get(`https://raw.githubusercontent.com/${repo}/main/${FB_PATH}?t=${Date.now()}`, { cache: 'no-store' }) } catch { throw new Error('تعذّر الاتصال. جلب منشورات الصفحة يحتاج إنترنت.') }
  if (res.status === 404) throw new Error(FB_PROBLEM['no-token'])
  if (!res.ok) throw new Error(`تعذّر جلب منشورات الصفحة (${res.status}).`)
  const f = await res.json() as Partial<FbFile>
  if (!Array.isArray(f?.posts)) throw new Error('ملف منشورات الصفحة غير مفهوم.')
  return { page: String(f.page ?? ''), fetchedAt: String(f.fetchedAt ?? ''), problem: typeof f.problem === 'string' ? f.problem : undefined,
    posts: f.posts.filter(p => p && typeof p.id === 'string' && typeof p.message === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.createdAt ?? '')) }
}

const ABOUT_TABLES = /تعليق|جدول|جداول|حوض|احواض|أحواض/
/**
 * The register rows the posts announce, each linked to its post, and the posts that seem to be about posted tables but gave no
 * block number in their text (the announcement is usually a picture there), for the user to open and read.
 */
export function rowsFromPosts(posts: FbPost[], localities: string[]): { rows: Omit<Posting, 'id'>[]; unread: FbPost[] } {
  const rows: Omit<Posting, 'id'>[] = [], unread: FbPost[] = []
  for (const p of posts) {
    // A post's own day stands for the posting day when its text gives none.
    const found = p.message.trim() ? parsePost(p.message, localities, p.createdAt) : []
    if (found.length) rows.push(...found.map(r => ({ ...r, source: 'facebook' as const, link: p.url || undefined })))
    else if (ABOUT_TABLES.test(p.message) || (!p.message.trim() && p.picture)) unread.push(p)
  }
  return { rows, unread }
}
