import { useSyncExternalStore } from 'react'
import { storage } from './store'

// Accounts kept on this device. Without a server this is a door, not a lock: it decides which screens
// a person sees on their own device, and it cannot protect data from someone who controls the browser.
// Phase two replaces the storage functions below with server calls; the screens stay the same.

export interface User { username: string; name: string; salt: string; hash: string; role: 'user' | 'developer'; createdAt: string }

const DEV_SALT = 'saydaliyati.developer.v1'
/** PBKDF2 of the developer code. The code itself is not in the source. */
const DEV_CODE_HASH = 'f59e8e9ee7460ea2e10f7b49c2dc745d4b8eeb5de45618f8e17beaff16834cab'
const enc = new TextEncoder()

async function derive(secret: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 }, key, 256)
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const clean = (username: string) => username.trim().toLowerCase()

export async function makeUser(users: User[], input: { username: string; name: string; password: string; devCode?: string }): Promise<User> {
  const username = clean(input.username)
  if (!/^\S{3,20}$/.test(username)) throw new Error('اسم المستخدم من 3 إلى 20 حرفاً بلا مسافات.')
  if (users.some((u) => u.username === username)) throw new Error('اسم المستخدم مسجَّل على هذا الجهاز. سجّل الدخول به، أو اختر اسماً آخر.')
  if (input.password.length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل.')
  if (!input.name.trim()) throw new Error('اكتب اسمك.')
  let role: User['role'] = 'user'
  const code = input.devCode?.trim().toUpperCase()
  if (code) {
    if ((await derive(code, DEV_SALT)) !== DEV_CODE_HASH) throw new Error('رمز المطوّر غير صحيح. اتركه فارغاً لإنشاء حساب عادي.')
    role = 'developer'
  }
  const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
  return { username, name: input.name.trim(), salt, hash: await derive(input.password, salt), role, createdAt: new Date().toISOString() }
}

export async function checkLogin(users: User[], username: string, password: string): Promise<User> {
  const user = users.find((u) => u.username === clean(username))
  // Same message for both cases, so the form does not reveal which usernames exist.
  if (!user || (await derive(password, user.salt)) !== user.hash) throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.')
  return user
}

const USERS = 'saydaliyati.users.v1', SESSION = 'saydaliyati.session.v1'
const read = (): User[] => { try { const v = JSON.parse(storage.get(USERS) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
let users = read()
let current: User | null = users.find((u) => u.username === storage.get(SESSION)) ?? null
const listeners = new Set<() => void>()
const signIn = (u: User | null) => { current = u; storage.set(SESSION, u?.username ?? ''); listeners.forEach((l) => l()) }

export async function register(input: Parameters<typeof makeUser>[1]) {
  const u = await makeUser(users, input)
  users = [...users, u]
  storage.set(USERS, JSON.stringify(users))
  signIn(u)
}
export async function login(username: string, password: string) { signIn(await checkLogin(users, username, password)) }
export const logout = () => signIn(null)
export function useUser(): User | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => current)
}
