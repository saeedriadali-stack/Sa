import { useSyncExternalStore } from 'react'
import { storage } from './store'

// Pharmacy management kept on this device: stock, sales, purchases and a simple profit summary.
// Phase two moves this to a server so it is shared between devices and backed up automatically.

export interface StockItem {
  id: string; name: string; productId?: string; barcode?: string
  qty: number; cost: number; price: number; expiry?: string; min: number
}
export interface TxnLine { itemId: string; name: string; qty: number; unit: number; cost: number }
export interface Txn { id: string; type: 'sale' | 'purchase'; at: string; lines: TxnLine[]; total: number; party?: string }
export interface Shop { items: StockItem[]; txns: Txn[] }

export const emptyShop: Shop = { items: [], txns: [] }
const round = (n: number) => Math.round(n * 100) / 100
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

export function findByBarcode(shop: Shop, code: string) {
  const c = code.trim()
  return c ? shop.items.find((i) => i.barcode === c) : undefined
}

export function upsertItem(shop: Shop, item: StockItem): Shop {
  const clash = item.barcode && shop.items.find((i) => i.barcode === item.barcode && i.id !== item.id)
  if (clash) throw new Error(`هذا الباركود مسجَّل للصنف «${clash.name}».`)
  const exists = shop.items.some((i) => i.id === item.id)
  return { ...shop, items: exists ? shop.items.map((i) => (i.id === item.id ? item : i)) : [...shop.items, item] }
}

export function sell(shop: Shop, lines: { itemId: string; qty: number }[], at = new Date()): Shop {
  if (lines.length === 0) throw new Error('السلة فارغة.')
  const out: TxnLine[] = []
  const items = shop.items.map((i) => ({ ...i }))
  for (const l of lines) {
    const item = items.find((i) => i.id === l.itemId)
    if (!item) throw new Error('صنف غير موجود في المخزون.')
    if (!(l.qty > 0)) throw new Error(`كمية غير صحيحة للصنف «${item.name}».`)
    if (l.qty > item.qty) throw new Error(`الكمية المتوفرة من «${item.name}» هي ${item.qty} فقط.`)
    item.qty -= l.qty
    out.push({ itemId: item.id, name: item.name, qty: l.qty, unit: item.price, cost: item.cost })
  }
  const total = round(out.reduce((s, l) => s + l.qty * l.unit, 0))
  return { items, txns: [{ id: newId(), type: 'sale', at: at.toISOString(), lines: out, total }, ...shop.txns] }
}

export function purchase(shop: Shop, lines: { itemId: string; qty: number; cost: number }[], supplier = '', at = new Date()): Shop {
  if (lines.length === 0) throw new Error('أضف صنفاً واحداً على الأقل.')
  const out: TxnLine[] = []
  const items = shop.items.map((i) => ({ ...i }))
  for (const l of lines) {
    const item = items.find((i) => i.id === l.itemId)
    if (!item) throw new Error('صنف غير موجود في المخزون.')
    if (!(l.qty > 0) || !(l.cost >= 0)) throw new Error(`كمية أو تكلفة غير صحيحة للصنف «${item.name}».`)
    // Weighted average cost, so profit stays right when the supplier price changes.
    const have = Math.max(item.qty, 0)
    item.cost = round((have * item.cost + l.qty * l.cost) / (have + l.qty))
    item.qty += l.qty
    out.push({ itemId: item.id, name: item.name, qty: l.qty, unit: l.cost, cost: l.cost })
  }
  const total = round(out.reduce((s, l) => s + l.qty * l.unit, 0))
  const txn: Txn = { id: newId(), type: 'purchase', at: at.toISOString(), lines: out, total }
  if (supplier.trim()) txn.party = supplier.trim()
  return { items, txns: [txn, ...shop.txns] }
}

export function summary(shop: Shop, from: Date, to: Date) {
  let sales = 0, cogs = 0, purchases = 0, count = 0
  for (const t of shop.txns) {
    const d = new Date(t.at)
    if (d < from || d >= to) continue
    if (t.type === 'sale') { sales += t.total; cogs += t.lines.reduce((s, l) => s + l.qty * l.cost, 0); count++ }
    else purchases += t.total
  }
  return { sales: round(sales), cogs: round(cogs), profit: round(sales - cogs), purchases: round(purchases), count }
}

export const stockValue = (shop: Shop) => round(shop.items.reduce((s, i) => s + i.qty * i.cost, 0))

export function stockAlerts(shop: Shop, today = new Date()) {
  const soon = new Date(today); soon.setDate(soon.getDate() + 90)
  const day = today.toISOString().slice(0, 10), limit = soon.toISOString().slice(0, 10)
  return {
    low: shop.items.filter((i) => i.qty <= i.min),
    expired: shop.items.filter((i) => i.expiry && i.expiry < day && i.qty > 0),
    expiring: shop.items.filter((i) => i.expiry && i.expiry >= day && i.expiry <= limit && i.qty > 0),
  }
}

export function parseBackup(text: string): Shop {
  const v = JSON.parse(text)
  if (v?.app !== 'saydaliyati-shop' || !Array.isArray(v.items) || !Array.isArray(v.txns)) throw new Error('هذا ليس ملف نسخة احتياطية من صيدليتي.')
  return { items: v.items, txns: v.txns }
}
export const makeBackup = (shop: Shop) => JSON.stringify({ app: 'saydaliyati-shop', version: 1, savedAt: new Date().toISOString(), ...shop })

const KEY = 'saydaliyati.shop.v1'
let shop: Shop = (() => { try { const v = JSON.parse(storage.get(KEY) ?? 'null'); return v?.items ? v : emptyShop } catch { return emptyShop } })()
const listeners = new Set<() => void>()
export function setShop(next: Shop) { shop = next; storage.set(KEY, JSON.stringify(shop)); listeners.forEach((l) => l()) }
export function useShop(): Shop { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => shop) }
export { newId }
