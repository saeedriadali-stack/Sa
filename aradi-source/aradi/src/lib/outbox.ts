// Suggestions a user writes or records for the developer. They wait on the device and are delivered
// to the developer's inbox (a small Google Apps Script of theirs) whenever the device is online.
import { getFile } from './files'

export type SuggestionKind = 'idea' | 'problem' | 'edit' | 'update'
export const SUGGESTION: Record<SuggestionKind, string> = { idea: 'اقتراح', problem: 'مشكلة', edit: 'طلب تعديل', update: 'طلب تحديث' }
/** The kinds a user picks from; a request for an update is raised by the update notice, not written by hand. */
export const WRITABLE: SuggestionKind[] = ['idea', 'problem', 'edit']
export interface Suggestion {
  id: string; kind: SuggestionKind; text: string; where?: string; createdAt: string
  audioId?: string; audioMime?: string; seconds?: number
  status: 'pending' | 'sent'; sentAt?: string; attempts: number; lastError?: string
}
export interface Sender { name: string; device: string; office?: string; phone?: string }

const KEY = 'aradi-outbox-v1'
export const loadOutbox = (): Suggestion[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
export const saveOutbox = (list: Suggestion[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* storage full or blocked */ } }

/** The text of a suggestion as the developer should read it, whichever way it travels. */
export function describe(s: Suggestion, from: Sender): string {
  return [`${SUGGESTION[s.kind]} من ${from.name}${from.office ? ` — ${from.office}` : ''}`, `التاريخ: ${s.createdAt.slice(0, 16).replace('T', ' ')}`,
    s.where ? `يخص: ${s.where}` : '', s.audioId ? `مرفق تسجيل صوتي (${s.seconds ?? '?'} ثانية)` : '', '', s.text.trim() || '(بلا نص)', '', from.phone ? `هاتف: ${from.phone}` : '', `معرّف الجهاز: ${from.device}`].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n').trim()
}

const b64 = (blob: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] ?? ''); r.onerror = () => reject(r.error); r.readAsDataURL(blob) })
export const audioExt = (mime = '') => (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'webm')

/** What is posted to the inbox. The id lets the inbox ignore a repeat of something it already forwarded. */
export async function payload(s: Suggestion, from: Sender, app = 'aradi') {
  const audio = s.audioId ? await getFile(s.audioId) : undefined
  return { app, id: s.id, kind: SUGGESTION[s.kind], name: from.name, office: from.office ?? '', phone: from.phone ?? '', device: from.device, where: s.where ?? '', text: s.text, createdAt: s.createdAt,
    body: describe(s, from), audio: audio ? await b64(audio) : '', mime: audio ? s.audioMime || audio.type || 'audio/webm' : '', ext: audioExt(s.audioMime || audio?.type), seconds: s.seconds ?? 0 }
}

export type Post = (url: string, body: string) => Promise<{ ok: boolean; error?: string }>
/** Sent as text/plain so the browser makes one plain request; Apps Script answers after a redirect. */
export const postJson: Post = async (url, body) => {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' })
    if (!res.ok) return { ok: false, error: `الصندوق ردّ بالخطأ ${res.status}` }
    const reply = await res.json().catch(() => null) as { ok?: boolean; error?: string } | null
    return reply?.ok ? { ok: true } : { ok: false, error: reply?.error || 'ردّ الصندوق غير مفهوم' }
  } catch { return { ok: false, error: 'تعذّر الوصول إلى الصندوق (لا إنترنت؟)' } }
}

/** Try to deliver everything still pending. Nothing is dropped on failure; it is tried again next time. */
export async function flush(list: Suggestion[], inbox: string, from: Sender, post: Post = postJson, now = () => new Date().toISOString()): Promise<Suggestion[]> {
  if (!inbox) return list
  const out: Suggestion[] = []
  for (const s of list) {
    if (s.status === 'sent') { out.push(s); continue }
    const r = await post(inbox, JSON.stringify(await payload(s, from)))
    out.push(r.ok ? { ...s, status: 'sent', sentAt: now(), attempts: s.attempts + 1, lastError: undefined } : { ...s, attempts: s.attempts + 1, lastError: r.error })
  }
  return out
}

let queue: Promise<unknown> = Promise.resolve()
/**
 * Deliver what is waiting in the stored outbox, one run at a time.
 * Only the delivery result is written back, onto whatever the outbox holds by then,
 * so a suggestion added or deleted while a send was in flight is neither lost nor resurrected.
 */
export function deliver(inbox: string, from: Sender, post: Post = postJson): Promise<Suggestion[]> {
  const run = queue.then(async () => {
    const done = new Map((await flush(loadOutbox(), inbox, from, post)).map(s => [s.id, s]))
    const merged = loadOutbox().map(s => done.get(s.id) ?? s)
    saveOutbox(merged)
    if (typeof dispatchEvent === 'function') dispatchEvent(new Event('aradi-outbox'))
    return merged
  })
  queue = run.catch(() => {})
  return run
}
