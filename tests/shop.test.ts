import { describe, expect, it } from 'vitest'
import { emptyShop, findByBarcode, makeBackup, parseBackup, purchase, sell, stockAlerts, stockValue, summary, upsertItem, type StockItem } from '../src/lib/shop'

const item = (over: Partial<StockItem> = {}): StockItem => ({ id: 'a', name: 'Acamol 500', barcode: '7290000000017', qty: 10, cost: 4, price: 7, min: 3, ...over })
const base = upsertItem(emptyShop, item())
const day = new Date('2026-11-29T10:00:00Z')

describe('pharmacy stock and accounts', () => {
  it('a sale lowers stock and records price and cost', () => {
    const s = sell(base, [{ itemId: 'a', qty: 3 }], day)
    expect(s.items[0].qty).toBe(7)
    expect(s.txns[0]).toMatchObject({ type: 'sale', total: 21 })
    expect(s.txns[0].lines[0]).toMatchObject({ unit: 7, cost: 4, qty: 3 })
    expect(base.items[0].qty).toBe(10)
  })
  it('refuses to sell more than is in stock, and changes nothing', () => {
    expect(() => sell(base, [{ itemId: 'a', qty: 11 }])).toThrow(/10/)
    expect(() => sell(base, [])).toThrow()
    expect(() => sell(base, [{ itemId: 'a', qty: 0 }])).toThrow()
  })
  it('a purchase raises stock and averages the cost', () => {
    const s = purchase(base, [{ itemId: 'a', qty: 10, cost: 6 }], 'مورّد', day)
    expect(s.items[0]).toMatchObject({ qty: 20, cost: 5 })
    expect(s.txns[0]).toMatchObject({ type: 'purchase', total: 60, party: 'مورّد' })
  })
  it('summarises sales, cost of goods, profit and purchases inside a period only', () => {
    let s = sell(base, [{ itemId: 'a', qty: 2 }], day)
    s = purchase(s, [{ itemId: 'a', qty: 5, cost: 4 }], '', day)
    s = sell(s, [{ itemId: 'a', qty: 1 }], new Date('2026-10-01T10:00:00Z'))
    const nov = summary(s, new Date('2026-11-01T00:00:00Z'), new Date('2026-12-01T00:00:00Z'))
    expect(nov).toEqual({ sales: 14, cogs: 8, profit: 6, purchases: 20, count: 1 })
    expect(stockValue(s)).toBe(48)
  })
  it('finds items by barcode and rejects a duplicate barcode', () => {
    expect(findByBarcode(base, ' 7290000000017 ')?.id).toBe('a')
    expect(findByBarcode(base, '')).toBeUndefined()
    expect(() => upsertItem(base, item({ id: 'b', name: 'Other' }))).toThrow(/Acamol/)
    expect(upsertItem(base, item({ price: 8 })).items).toHaveLength(1)
  })
  it('flags low stock, expired and soon-to-expire items', () => {
    let s = upsertItem(base, item({ id: 'b', name: 'B', barcode: '2', qty: 2 }))
    s = upsertItem(s, item({ id: 'c', name: 'C', barcode: '3', expiry: '2026-10-01' }))
    s = upsertItem(s, item({ id: 'd', name: 'D', barcode: '4', expiry: '2027-01-15' }))
    s = upsertItem(s, item({ id: 'e', name: 'E', barcode: '5', expiry: '2028-01-01' }))
    const a = stockAlerts(s, day)
    expect(a.low.map((i) => i.id)).toEqual(['b'])
    expect(a.expired.map((i) => i.id)).toEqual(['c'])
    expect(a.expiring.map((i) => i.id)).toEqual(['d'])
  })
  it('round-trips a backup and rejects foreign files', () => {
    const s = sell(base, [{ itemId: 'a', qty: 1 }], day)
    expect(parseBackup(makeBackup(s))).toEqual(s)
    expect(() => parseBackup('{"items":[]}')).toThrow()
  })
})
