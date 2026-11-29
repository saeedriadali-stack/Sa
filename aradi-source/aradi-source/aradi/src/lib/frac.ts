/** Exact rational numbers; always reduced, denominator positive. */
export interface Frac { n: bigint; d: bigint }

const gcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a }

export function F(n: bigint | number, d: bigint | number = 1): Frac {
  let N = BigInt(n), D = BigInt(d)
  if (D === 0n) throw new Error('مقام الكسر صفر')
  if (D < 0n) { N = -N; D = -D }
  const g = gcd(N, D) || 1n
  return { n: N / g, d: D / g }
}
export const ZERO = F(0), ONE = F(1)

/** Accepts "3/8", "3", and Arabic-Indic digits. */
export function parse(text: string): Frac {
  const t = text.trim().replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/\s+/g, '')
  const m = /^(-?\d+)(?:\/(\d+))?$/.exec(t)
  if (!m) throw new Error(`كسر غير صالح: ${text}`)
  return F(BigInt(m[1]), m[2] ? BigInt(m[2]) : 1n)
}
export const tryParse = (text: string): Frac | null => { try { return parse(text) } catch { return null } }

export const str = (a: Frac) => (a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`)
export const add = (a: Frac, b: Frac) => F(a.n * b.d + b.n * a.d, a.d * b.d)
export const sub = (a: Frac, b: Frac) => F(a.n * b.d - b.n * a.d, a.d * b.d)
export const mul = (a: Frac, b: Frac) => F(a.n * b.n, a.d * b.d)
export const div = (a: Frac, b: Frac) => F(a.n * b.d, a.d * b.n)
export const cmp = (a: Frac, b: Frac) => { const x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0 }
export const eq = (a: Frac, b: Frac) => a.n === b.n && a.d === b.d
export const isZero = (a: Frac) => a.n === 0n
export const sum = (list: Frac[]) => list.reduce(add, ZERO)
export const lcmDen = (list: Frac[]) => list.reduce((l, f) => (l / gcd(l, f.d)) * f.d, 1n)
export const toNumber = (a: Frac) => Number(a.n) / Number(a.d)
