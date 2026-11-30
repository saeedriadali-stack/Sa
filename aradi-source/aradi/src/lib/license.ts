/**
 * Offline registration: the developer's password yields a signing key; the matching public key is baked into
 * the distributed file. A user sends a request code, the developer answers with a signed activation code bound
 * to that device. Nothing secret is stored in the app, and no server is involved.
 *
 * This keeps ordinary users out; it cannot stop someone who edits the file itself.
 */
export interface RequestInfo { name: string; office: string; phone: string; device: string; date: string }
export interface Grant { device: string; name: string; issued: string; expires?: string; role?: 'developer' }
export interface DevKey { privateKey: CryptoKey; pub: string }

const enc = new TextEncoder(), dec = new TextDecoder()
export const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export function unb64u(text: string): Uint8Array<ArrayBuffer> {
  const s = text.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(bin, c => c.charCodeAt(0))
}
const toHex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, '0')).join('')
const fromBig = (v: bigint) => Uint8Array.from(v.toString(16).padStart(64, '0').match(/../g)!.map(h => parseInt(h, 16)))

// ---- NIST P-256: only what is needed to turn a private scalar into its public point ----
const P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n
const GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n
const GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n
const mod = (a: bigint) => ((a % P) + P) % P
function inv(a: bigint): bigint { let [r0, r1, s0, s1] = [mod(a), P, 1n, 0n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1] } return mod(s0) }
type Pt = [bigint, bigint] | null
function addPt(a: Pt, b: Pt): Pt {
  if (!a) return b; if (!b) return a
  const [x1, y1] = a, [x2, y2] = b
  if (x1 === x2 && mod(y1 + y2) === 0n) return null
  const m = x1 === x2 ? mod((3n * x1 * x1 - 3n) * inv(2n * y1)) : mod((y2 - y1) * inv(x2 - x1))
  const x3 = mod(m * m - x1 - x2); return [x3, mod(m * (x1 - x3) - y1)]
}
function publicPoint(d: bigint): [bigint, bigint] {
  let acc: Pt = null, base: Pt = [GX, GY]
  for (let k = d; k > 0n; k >>= 1n) { if (k & 1n) acc = addPt(acc, base); base = addPt(base, base) }
  return acc as [bigint, bigint]
}

/** Deliberately slow, so guessing the developer's password from the public key is expensive. */
const ROUNDS = 310_000
export async function deriveDevKey(password: string): Promise<DevKey> {
  const material = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('aradi-developer-key-v1'), iterations: ROUNDS }, material, 256))
  const d = (BigInt('0x' + toHex(bits)) % (N - 1n)) + 1n
  const [x, y] = publicPoint(d)
  const jwk = { kty: 'EC', crv: 'P-256', d: b64u(fromBig(d)), x: b64u(fromBig(x)), y: b64u(fromBig(y)) }
  const privateKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  return { privateKey, pub: `${jwk.x}.${jwk.y}` }
}

const PREFIX_REQ = 'ARADI-REQ-', PREFIX_ACT = 'ARADI-ACT-'
const clean = (code: string) => code.replace(/\s+/g, '')

export const makeRequest = (info: RequestInfo) => PREFIX_REQ + b64u(enc.encode(JSON.stringify(info)))
export function parseRequest(code: string): RequestInfo | null {
  try {
    const c = clean(code); if (!c.startsWith(PREFIX_REQ)) return null
    const o = JSON.parse(dec.decode(unb64u(c.slice(PREFIX_REQ.length))))
    return typeof o?.device === 'string' && o.device.length >= 8 && typeof o.name === 'string' && o.name.trim()
      ? { name: o.name, office: String(o.office ?? ''), phone: String(o.phone ?? ''), device: o.device, date: String(o.date ?? '') } : null
  } catch { return null }
}

export async function issue(key: DevKey, grant: Grant): Promise<string> {
  const body = enc.encode(JSON.stringify(grant))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, body))
  return `${PREFIX_ACT}${b64u(body)}.${b64u(sig)}`
}

/** The grant inside an activation code, only if the developer's key really signed it. */
export async function verify(pub: string, code: string): Promise<Grant | null> {
  try {
    const c = clean(code); if (!c.startsWith(PREFIX_ACT)) return null
    const [body, sig] = c.slice(PREFIX_ACT.length).split('.'); const [x, y] = pub.split('.')
    if (!body || !sig || !x || !y) return null
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const bytes = unb64u(body)
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(sig), bytes))) return null
    const g = JSON.parse(dec.decode(bytes))
    return typeof g?.device === 'string' && typeof g.name === 'string' ? g : null
  } catch { return null }
}

export type Check = { ok: true; grant: Grant } | { ok: false; reason: string }
export async function checkActivation(pub: string, code: string, device: string, today: string): Promise<Check> {
  const grant = await verify(pub, code)
  if (!grant) return { ok: false, reason: 'رمز التفعيل غير صحيح أو لم يصدر عن مطوّر هذه النسخة.' }
  if (grant.device !== device) return { ok: false, reason: 'رمز التفعيل صادر لجهاز أو متصفح آخر. أرسل رمز الطلب الظاهر هنا إلى المطوّر.' }
  if (grant.expires && grant.expires < today) return { ok: false, reason: `انتهت صلاحية التفعيل في ${grant.expires}. اطلب تجديده من المطوّر.` }
  return { ok: true, grant }
}

// ---------- stopping users after approval ----------
/** The developer's signed list of devices that may no longer use the app. Newer lists replace older ones. */
export interface RevocationList { issued: string; revoked: string[] }
const PREFIX_REV = 'ARADI-REV-'

export async function signList(key: DevKey, list: RevocationList): Promise<string> {
  const body = enc.encode(JSON.stringify(list))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, body))
  return `${PREFIX_REV}${b64u(body)}.${b64u(sig)}`
}
/** The list, only if the developer's key signed it; anything else (tampered, another developer's, garbage) is null. */
export async function verifyList(pub: string, text: string): Promise<RevocationList | null> {
  try {
    const c = clean(text); if (!c.startsWith(PREFIX_REV)) return null
    const [body, sig] = c.slice(PREFIX_REV.length).split('.'); const [x, y] = pub.split('.')
    if (!body || !sig || !x || !y) return null
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const bytes = unb64u(body)
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(sig), bytes))) return null
    const l = JSON.parse(dec.decode(bytes))
    return typeof l?.issued === 'string' && Array.isArray(l.revoked) && l.revoked.every((d: unknown) => typeof d === 'string') ? { issued: l.issued, revoked: l.revoked } : null
  } catch { return null }
}

/** What this device last learned about the list. `checkedAt` is the last time the published list was actually reached. */
export interface RevocationState { issued: string; revoked: string[]; checkedAt: string }
/** Days a device may run without reaching the published list before it must go online once. */
export const OFFLINE_DAYS = 14
export type Standing = 'ok' | 'revoked' | 'stale'
export function standing(state: RevocationState | null, device: string, today: string, activatedAt: string): Standing {
  if (state?.revoked.includes(device)) return 'revoked'
  const last = state?.checkedAt ?? activatedAt
  const days = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(last.slice(0, 10) + 'T00:00:00Z')) / 86400000)
  return days > OFFLINE_DAYS ? 'stale' : 'ok'
}
/** A fetched list replaces the stored one unless it is older (someone replaying a list from before a user was stopped). */
export function mergeList(prev: RevocationState | null, fetched: RevocationList | null, now: string): RevocationState {
  if (fetched && (!prev || fetched.issued >= prev.issued)) return { issued: fetched.issued, revoked: fetched.revoked, checkedAt: now }
  return { issued: prev?.issued ?? '', revoked: prev?.revoked ?? [], checkedAt: now }
}

// ---------- the user's own password, checked on this device ----------
export interface PassHash { salt: string; hash: string }
async function pbkdf(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const material = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  return b64u(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150_000 }, material, 256)))
}
export async function makePass(password: string): Promise<PassHash> {
  const salt = crypto.getRandomValues(new Uint8Array(16)); return { salt: b64u(salt), hash: await pbkdf(password, salt) }
}
export async function checkPass(password: string, p: PassHash): Promise<boolean> {
  try { return (await pbkdf(password, unb64u(p.salt))) === p.hash } catch { return false }
}
