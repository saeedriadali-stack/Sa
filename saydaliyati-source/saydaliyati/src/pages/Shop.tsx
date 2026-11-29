import { useEffect, useRef, useState } from 'react'
import { go } from '../lib/router'
import { findByBarcode, makeBackup, newId, parseBackup, purchase, sell, setShop, stockAlerts, stockValue, summary, upsertItem, useShop, type Shop as ShopData, type StockItem } from '../lib/shop'
import { useData } from '../lib/store'
import { Back, Latin } from '../ui'

const money = (n: number) => `${n.toFixed(2)} ₪`
const TABS = [['sell', 'بيع'], ['stock', 'المخزون'], ['buy', 'شراء'], ['accounts', 'الحسابات']] as const
type Tab = (typeof TABS)[number][0]

/** Barcode entry: typing, a USB/Bluetooth scanner (it types the digits then Enter), or the phone camera. */
function BarcodeField({ id, value, onChange, onEnter, placeholder }: { id: string; value: string; onChange: (v: string) => void; onEnter?: (v: string) => void; placeholder?: string }) {
  const [scanning, setScanning] = useState(false)
  const [problem, setProblem] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (!scanning) return
    let stop = false, stream: MediaStream | undefined
    const Detector = (window as unknown as { BarcodeDetector?: new (o: object) => { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> } }).BarcodeDetector
    ;(async () => {
      try {
        if (!Detector) throw new Error('unsupported')
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stop) return
        video.current!.srcObject = stream
        await video.current!.play()
        const detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'code_128', 'code_39'] })
        while (!stop) {
          const found = await detector.detect(video.current!).catch(() => [])
          if (found[0]) { onChange(found[0].rawValue); onEnter?.(found[0].rawValue); setScanning(false); return }
          await new Promise((r) => setTimeout(r, 200))
        }
      } catch (e) {
        setProblem((e as Error).message === 'unsupported'
          ? 'المسح بالكاميرا غير مدعوم في هذا المتصفح. اكتب الرقم، أو استخدم قارئ باركود.'
          : 'تعذّر فتح الكاميرا. اسمح للتطبيق باستخدامها، أو اكتب الرقم.')
        setScanning(false)
      }
    })()
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [scanning])  // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="barcode">
      <div className="barcode-row">
        <input id={id} type="text" inputMode="numeric" dir="ltr" autoComplete="off" placeholder={placeholder ?? 'رقم الباركود'} value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(value) } }} />
        <button type="button" onClick={() => { setProblem(''); setScanning(!scanning) }}>{scanning ? 'أوقف الكاميرا' : 'امسح بالكاميرا'}</button>
      </div>
      {scanning && <video ref={video} className="scan-video" muted playsInline />}
      {problem && <p className="note">{problem}</p>}
    </div>
  )
}

function ItemForm({ item, shop, onDone }: { item?: StockItem; shop: ShopData; onDone: () => void }) {
  const { products } = useData()
  const [d, setD] = useState({ name: item?.name ?? '', barcode: item?.barcode ?? '', qty: String(item?.qty ?? ''), cost: String(item?.cost ?? ''), price: String(item?.price ?? ''), expiry: item?.expiry ?? '', min: String(item?.min ?? 5) })
  const [error, setError] = useState('')
  const set = (k: keyof typeof d) => (v: string) => setD((x) => ({ ...x, [k]: v }))
  const save = () => {
    const name = d.name.trim(), qty = Number(d.qty || 0), cost = Number(d.cost || 0), price = Number(d.price || 0)
    if (!name) return setError('اكتب اسم الصنف.')
    if ([qty, cost, price].some((n) => !Number.isFinite(n) || n < 0)) return setError('الكمية والأسعار أرقام غير سالبة.')
    const match = products.find((p) => `${p.en} ${p.strength}`.trim().toLowerCase() === name.toLowerCase())
    const next: StockItem = { id: item?.id ?? newId(), name, qty, cost, price, min: Number(d.min || 0) }
    if (d.barcode.trim()) next.barcode = d.barcode.trim()
    if (d.expiry) next.expiry = d.expiry
    if (match ?? item?.productId) next.productId = match?.id ?? item?.productId
    try { setShop(upsertItem(shop, next)); onDone() } catch (e) { setError((e as Error).message) }
  }
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
      <h2>{item ? 'تعديل صنف' : 'صنف جديد'}</h2>
      <label className="field"><span>اسم الصنف (اختر من الدليل أو اكتب اسماً جديداً)</span>
        <input type="text" list="directory" value={d.name} onChange={(e) => set('name')(e.target.value)} />
        <datalist id="directory">{products.map((p) => <option key={p.id} value={`${p.en} ${p.strength}`.trim()}>{p.ar}</option>)}</datalist>
      </label>
      <div className="field"><label htmlFor="item-barcode"><span>الباركود</span></label><BarcodeField id="item-barcode" value={d.barcode} onChange={set('barcode')} /></div>
      <div className="grid3">
        <label className="field"><span>الكمية</span><input type="text" inputMode="decimal" dir="ltr" value={d.qty} onChange={(e) => set('qty')(e.target.value)} /></label>
        <label className="field"><span>سعر الشراء ₪</span><input type="text" inputMode="decimal" dir="ltr" value={d.cost} onChange={(e) => set('cost')(e.target.value)} /></label>
        <label className="field"><span>سعر البيع ₪</span><input type="text" inputMode="decimal" dir="ltr" value={d.price} onChange={(e) => set('price')(e.target.value)} /></label>
      </div>
      <div className="grid3">
        <label className="field"><span>تاريخ الانتهاء</span><input type="date" value={d.expiry} onChange={(e) => set('expiry')(e.target.value)} /></label>
        <label className="field"><span>نبّهني عند كمية</span><input type="text" inputMode="numeric" dir="ltr" value={d.min} onChange={(e) => set('min')(e.target.value)} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button type="submit" className="primary">احفظ الصنف</button><button type="button" onClick={onDone}>إلغاء</button></div>
    </form>
  )
}

function Stock({ shop }: { shop: ShopData }) {
  const [editing, setEditing] = useState<StockItem | 'new' | null>(null)
  const [f, setF] = useState('')
  const alerts = stockAlerts(shop)
  if (editing) return <ItemForm item={editing === 'new' ? undefined : editing} shop={shop} onDone={() => setEditing(null)} />
  const flag = (i: StockItem) => alerts.expired.includes(i) ? ['off', 'منتهي'] : alerts.expiring.includes(i) ? ['draft', 'ينتهي قريباً'] : alerts.low.includes(i) ? ['draft', 'كمية قليلة'] : null
  const items = shop.items.filter((i) => `${i.name} ${i.barcode ?? ''}`.toLowerCase().includes(f.toLowerCase()))
  return (
    <>
      <div className="filters">
        <input type="search" placeholder="ابحث بالاسم أو الباركود" value={f} onChange={(e) => setF(e.target.value)} aria-label="ابحث في المخزون" />
        <button className="primary" onClick={() => setEditing('new')}>أضف صنفاً</button>
      </div>
      {shop.items.length === 0 && <div className="empty"><p><strong>المخزون فارغ.</strong></p><p>أضف أول صنف: اسمه، باركوده، كميته وسعره. بعدها يمكنك بيعه بمسح الباركود.</p></div>}
      {alerts.expired.length + alerts.expiring.length + alerts.low.length > 0 && (
        <p className="note draft-note">{alerts.expired.length} منتهي الصلاحية، {alerts.expiring.length} ينتهي خلال 90 يوماً، {alerts.low.length} بكمية قليلة.</p>
      )}
      <ul className="edit-list">
        {items.map((i) => {
          const fl = flag(i)
          return (
            <li key={i.id}>
              <span className="edit-name"><strong><Latin>{i.name}</Latin></strong><small>{i.qty} قطعة — بيع {money(i.price)}{i.expiry && <> — ينتهي <Latin>{i.expiry}</Latin></>}</small></span>
              {fl && <span className={`badge ${fl[0]}`}>{fl[1]}</span>}
              <button onClick={() => setEditing(i)}>عدّل</button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Sell({ shop }: { shop: ShopData }) {
  const [code, setCode] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const add = (i: StockItem) => { setCart((c) => ({ ...c, [i.id]: (c[i.id] ?? 0) + 1 })); setCode(''); setMsg(null) }
  const enter = (v: string) => {
    const hit = findByBarcode(shop, v) ?? shop.items.find((i) => i.name.toLowerCase() === v.trim().toLowerCase())
    if (hit) add(hit); else if (v.trim()) setMsg({ ok: false, text: 'لا يوجد صنف بهذا الباركود في المخزون. أضفه من تبويب المخزون أولاً.' })
  }
  const matches = code.trim().length >= 2 ? shop.items.filter((i) => i.name.toLowerCase().includes(code.trim().toLowerCase())).slice(0, 5) : []
  const lines = Object.entries(cart).map(([id, qty]) => ({ item: shop.items.find((i) => i.id === id)!, qty })).filter((l) => l.item)
  const total = lines.reduce((s, l) => s + l.qty * l.item.price, 0)
  const setQty = (id: string, q: number) => setCart((c) => { const n = { ...c }; if (q <= 0) delete n[id]; else n[id] = q; return n })
  const finish = () => {
    try { setShop(sell(shop, lines.map((l) => ({ itemId: l.item.id, qty: l.qty })))); setCart({}); setMsg({ ok: true, text: `سُجّل البيع: ${money(total)}` }) }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }
  return (
    <>
      <div className="field"><label htmlFor="sell-code"><span>امسح الباركود أو اكتب اسم الصنف</span></label>
        <BarcodeField id="sell-code" value={code} onChange={setCode} onEnter={enter} placeholder="باركود أو اسم" /></div>
      {matches.length > 0 && <p className="chips">{matches.map((i) => <a key={i.id} href="#/shop" onClick={(e) => { e.preventDefault(); add(i) }}><Latin>{i.name}</Latin></a>)}</p>}
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
      {lines.length === 0 ? <p className="empty">السلة فارغة. امسح باركود أول صنف لتبدأ البيع.</p> : (
        <>
          <ul className="edit-list cart">
            {lines.map(({ item, qty }) => (
              <li key={item.id}>
                <span className="edit-name"><strong><Latin>{item.name}</Latin></strong><small>{money(item.price)} × {qty} = {money(item.price * qty)}</small></span>
                <button aria-label="أنقص" onClick={() => setQty(item.id, qty - 1)}>−</button>
                <b className="qty">{qty}</b>
                <button aria-label="زد" onClick={() => setQty(item.id, qty + 1)}>+</button>
              </li>
            ))}
          </ul>
          <div className="total"><span>المجموع</span><strong>{money(total)}</strong></div>
          <div className="actions"><button className="primary big" onClick={finish}>أتمم البيع</button><button onClick={() => setCart({})}>أفرغ السلة</button></div>
        </>
      )}
    </>
  )
}

function Buy({ shop }: { shop: ShopData }) {
  const [itemId, setItemId] = useState('')
  const [qty, setQty] = useState('')
  const [cost, setCost] = useState('')
  const [supplier, setSupplier] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  if (shop.items.length === 0) return <p className="empty">أضف الصنف في تبويب المخزون أولاً، ثم سجّل مشترياته هنا.</p>
  const save = () => {
    try {
      setShop(purchase(shop, [{ itemId, qty: Number(qty), cost: Number(cost) }], supplier))
      setMsg({ ok: true, text: `سُجّل الشراء: ${money(Number(qty) * Number(cost))}، وزادت الكمية في المخزون.` }); setQty(''); setCost('')
    } catch (e) { setMsg({ ok: false, text: itemId ? (e as Error).message : 'اختر الصنف.' }) }
  }
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); save() }}>
      <label className="field"><span>الصنف</span>
        <select value={itemId} onChange={(e) => { setItemId(e.target.value); setCost(String(shop.items.find((i) => i.id === e.target.value)?.cost ?? '')) }}>
          <option value="">اختر صنفاً</option>
          {shop.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </label>
      <div className="grid3">
        <label className="field"><span>الكمية المشتراة</span><input type="text" inputMode="decimal" dir="ltr" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <label className="field"><span>سعر الشراء للقطعة ₪</span><input type="text" inputMode="decimal" dir="ltr" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
      </div>
      <label className="field"><span>المورّد (اختياري)</span><input type="text" value={supplier} onChange={(e) => setSupplier(e.target.value)} /></label>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
      <div className="actions"><button type="submit" className="primary">سجّل الشراء</button></div>
    </form>
  )
}

function Accounts({ shop }: { shop: ShopData }) {
  const [period, setPeriod] = useState<'day' | 'month' | 'all'>('day')
  const [backup, setBackup] = useState('')
  const [msg, setMsg] = useState('')
  const now = new Date()
  const from = period === 'day' ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : period === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(0)
  const s = summary(shop, from, new Date(now.getTime() + 864e5))
  return (
    <>
      <div className="tabs small" role="tablist">
        {([['day', 'اليوم'], ['month', 'هذا الشهر'], ['all', 'الكل']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={period === k} onClick={() => setPeriod(k)}>{l}</button>)}
      </div>
      <dl className="stats">
        <div><dt>المبيعات ({s.count} فاتورة)</dt><dd>{money(s.sales)}</dd></div>
        <div><dt>تكلفة ما بيع</dt><dd>{money(s.cogs)}</dd></div>
        <div className="key"><dt>الربح الإجمالي</dt><dd>{money(s.profit)}</dd></div>
        <div><dt>المشتريات</dt><dd>{money(s.purchases)}</dd></div>
        <div><dt>قيمة المخزون الآن</dt><dd>{money(stockValue(shop))}</dd></div>
      </dl>
      <p className="note">الربح الإجمالي = المبيعات − تكلفة ما بيع. لا يشمل الإيجار والرواتب والضرائب.</p>
      <h2>آخر الحركات</h2>
      {shop.txns.length === 0 && <p className="empty">لا حركات بعد. تظهر هنا كل عملية بيع وشراء.</p>}
      <ul className="edit-list">
        {shop.txns.slice(0, 30).map((t) => (
          <li key={t.id}>
            <span className={`badge ${t.type === 'sale' ? 'local' : 'avail'}`}>{t.type === 'sale' ? 'بيع' : 'شراء'}</span>
            <span className="edit-name"><Latin>{t.lines.map((l) => `${l.name} ×${l.qty}`).join('، ')}</Latin><small><Latin>{new Date(t.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</Latin>{t.party && ` — ${t.party}`}</small></span>
            <strong>{money(t.total)}</strong>
          </li>
        ))}
      </ul>
      <section className="export">
        <h3>النسخة الاحتياطية</h3>
        <p className="note">بيانات المخزون والحسابات محفوظة على هذا الجهاز فقط. خذ نسخة احتياطية بانتظام واحفظها خارج الجهاز.</p>
        <div className="actions">
          <button onClick={() => { const text = makeBackup(shop); setBackup(text); navigator.clipboard?.writeText(text).then(() => setMsg('نُسخت النسخة الاحتياطية. الصقها في رسالة أو ملف واحفظها.'), () => setMsg('انسخ النص من المربع واحفظه.')) }}>انسخ نسخة احتياطية</button>
          <button onClick={() => { try { setShop(parseBackup(backup)); setMsg('استُرجعت البيانات من النسخة.') } catch (e) { setMsg(e instanceof SyntaxError ? 'الصق نص النسخة الاحتياطية في المربع أولاً.' : (e as Error).message) } }}>استرجع من النص في المربع</button>
        </div>
        <textarea id="shop-backup" rows={3} aria-label="نص النسخة الاحتياطية" placeholder="الصق هنا نسخة احتياطية لاسترجاعها" value={backup} onChange={(e) => setBackup(e.target.value)} />
        {msg && <p className="note" role="status">{msg}</p>}
      </section>
    </>
  )
}

export function Shop({ tab }: { tab?: string }) {
  const shop = useShop()
  const current: Tab = TABS.some(([k]) => k === tab) ? (tab as Tab) : 'sell'
  return (
    <>
      <Back />
      <h1>إدارة الصيدلية</h1>
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={k === current} onClick={() => go(`/shop/${k}`)}>{l}</button>)}
      </div>
      <div className="tab-body">
        {current === 'sell' && <Sell shop={shop} />}
        {current === 'stock' && <Stock shop={shop} />}
        {current === 'buy' && <Buy shop={shop} />}
        {current === 'accounts' && <Accounts shop={shop} />}
      </div>
    </>
  )
}
