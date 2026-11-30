import { useRef, useState } from 'react'
import { ingestAll } from '../ingest'
import { go, useStore } from '../state'

/** Drop zone / button that archives one or more files; a single file opens its record for review. */
export default function Upload({ compact }: { compact?: boolean }) {
  const { db, update } = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<{ message: string; fraction?: number } | null>(null)
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const take = async (list: FileList | File[] | null) => {
    const files = [...(list ?? [])]; if (!files.length || busy) return
    setError(''); let current = db; let last = ''; let made = 0; const problems: string[] = []
    try {
      for (const [i, file] of files.entries()) {
        const prefix = files.length > 1 ? `(${i + 1} من ${files.length}) ` : ''
        setBusy({ message: prefix + 'حفظ الملف…' })
        const got = await ingestAll(current, file, (m, f) => setBusy({ message: prefix + m, fraction: f }))
        if (got.length > 1) problems.push(`${file.name}: فُصل إلى ${got.length} كتب، كل كتاب مع مرفقاته في سجل وملف مستقلين. راجع حدود كل كتاب.`)
        for (const { doc, problem } of got) {
          if (problem) { problems.push(`${file.name}: ${problem}`); sessionStorage.setItem('aradi-note-' + doc.id, problem) }
          current = { ...current, docs: [...current.docs, doc] }
          update(d => { d.docs.push(doc) }); last = doc.id; made++
        }
      }
      if (made === 1) go('doc/' + last); else { if (problems.length) setError(problems.join('\n')); if (made > 1) go('archive') }
    } catch (e) { setError('تعذّرت الأرشفة: ' + (e instanceof Error ? e.message : String(e))) }
    finally { setBusy(null); if (input.current) input.current.value = '' }
  }
  return <div className={'drop' + (over ? ' over' : '') + (compact ? ' compact' : '')}
    onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
    onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files) }}>
    <input ref={input} type="file" hidden multiple accept="application/pdf,image/*" onChange={e => take(e.target.files)} />
    {busy ? <div className="reading" role="status"><span className="spin" aria-hidden />{busy.message}
        {busy.fraction !== undefined && <progress value={busy.fraction} max={1} />}</div>
      : <>
        <div className="dropicon" aria-hidden>📥</div>
        <div><b>أرشفة كتاب وارد</b><p>اسحب ملف PDF أو صورة إلى هنا، أو اختره. التطبيق يقرؤه ويقترح نوعه ورقمه وجهته ومواعيده.</p></div>
        <button className="btn primary" onClick={() => input.current?.click()}>اختر ملفاً…</button>
      </>}
    {error && <p className="refuse" role="alert">{error}</p>}
  </div>
}
