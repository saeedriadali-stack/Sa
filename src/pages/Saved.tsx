import { useData, useIdList } from '../lib/store'
import type { Product } from '../lib/types'
import { Back, ProductList } from '../ui'

export function Saved() {
  const { prod } = useData()
  const saved = useIdList('saved')
  const items = saved.ids.map((id) => prod.get(id)).filter((p): p is Product => !!p)
  return (
    <>
      <Back />
      <h1>الأدوية المحفوظة</h1>
      {items.length === 0 ? (
        <div className="empty">
          <p><strong>لم تحفظ أي دواء بعد.</strong></p>
          <p>افتح أي دواء واضغط «احفظ» ليبقى هنا في متناول يدك، مثل أدويتك الدائمة أو أدوية العائلة.</p>
        </div>
      ) : (
        <>
          <p className="lead">محفوظة على هذا الجهاز فقط.</p>
          <ProductList items={items} />
        </>
      )}
    </>
  )
}
