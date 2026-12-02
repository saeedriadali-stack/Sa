import { useRef, useState } from 'react'
import { aiOn } from '../lib/aikey'
import { today } from '../lib/archive'
import { deleteFile, getFile, putFile } from '../lib/files'
import { MONTH_NAME, monthList, valueItems, addIndicator, applyReport, collectExtras, detectMonth, detectOffice, groupPages, missingOffices, renameOffice, type ReadReport, monthCsv, monthLabel, monthTable, monthWord, reportFor, suggestValues, yearCsv, yearTable } from '../lib/office'
import { uid } from '../lib/store'
import type { DocFile, Indicator, MonthlyReport } from '../lib/types'
import type { FormItem } from '../lib/form'
import { openBlob, printPage, saveBlob } from '../native'
import { useStore } from '../state'
import { Section, download } from '../ui'

/** The offices' monthly figures, the department's monthly report built from them, and the yearly roll-up. */
export default function Reports() {
  const { db, update } = useStore()
  const [tab, setTab] = useState<'month' | 'year'>('month')
  const [month, setMonth] = useState(today().slice(0, 7))
  const [year, setYear] = useState(today().slice(0, 4)); const [office, setOffice] = useState('')
  const [busy, setBusy] = useState(''); const [log, setLog] = useState<string[]>([])
  const file = useRef<HTMLInputElement>(null)
  const { offices, indicators } = db.settings
  const ensure = (d: typeof db, of: string, m: string): MonthlyReport => { let r = d.reports.find(x => x.office === of && x.month === m); if (!r) { r = { id: uid(), office: of, month: m, values: {}, files: [] }; d.reports.push(r) } return r }
  const setValue = (of: string, id: string, text: string) => update(d => { const r = ensure(d, of, month); const v = Number(text); if (text.trim() === '' || !Number.isFinite(v)) delete r.values[id]; else r.values[id] = v })

  // The department's own blank report: its table names the rows, and it is the file that gets filled on export.
  const tpl = db.settings.reportTemplate; const tplInput = useRef<HTMLInputElement>(null); const [tplNote, setTplNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [found, setFound] = useState<string[] | null>(null); const [form, setForm] = useState<FormItem[] | null>(null)
  const SHAPE = { columns: 'صف لكل بند وعمود لكل مكتب', rows: 'صف لكل مكتب وعمود لكل بند', single: 'قائمة بنود وخانة لكل بند' }
  /** Reads the form: by the AI when it is on (it understands any layout from the form's text), else by the table's shape. */
  const analyse = async (bytes: Uint8Array): Promise<string[]> => {
    // The department's own form (items with a small table each) is read exactly, with no guessing and no AI.
    const items = (await import('../lib/form')).readForm(bytes)
    if (items.length) {
      setForm(items); update(d => { delete d.settings.reportTemplateMap })
      const nl = items.filter(i => i.kind === 'list').length
      setTplNote({ ok: true, text: `قُرئ النموذج: ${items.length} بنداً — ${nl} منها قوائم (لكل بند جدوله: ${[...new Set(items.flatMap(i => i.columns ?? []))].slice(0, 5).join('، ')}…) و${items.length - nl} رقم واحد.` })
      return items.map(i => i.label)
    }
    setForm(null)
    const T = await import('../lib/template')
    if (aiOn()) try {
      setTplNote({ ok: true, text: 'يحلّل الذكاء الاصطناعي نص النموذج…' })
      const ai = await import('../lib/ai'); const got = await ai.readTemplate(T.outlineOf(bytes), offices); const map = T.checkMap(bytes, got, offices)
      if (map.items.length) {
        update(d => { d.settings.reportTemplateMap = map })
        const noCell = map.items.filter(l => !map.cells.some(c => c.label === l)).length
        setTplNote({ ok: true, text: `حلّل الذكاء الاصطناعي النموذج: ${map.items.length} بنداً، وحدّد ${map.cells.length} خانة للتعبئة${noCell ? `؛ ${noCell} بنداً لم يجد لها خانة فارغة` : ''}.${got.remarks.trim() ? ' ' + got.remarks.trim() : ''}` })
        return map.items
      }
      setTplNote({ ok: false, text: 'لم يجد الذكاء الاصطناعي بنوداً رقمية في النموذج؛ قُرئ بشكل الجدول بدلاً من ذلك.' })
    } catch (e) { setTplNote({ ok: false, text: `${e instanceof Error ? e.message : String(e)} قُرئ النموذج بشكل الجدول بدلاً من ذلك.` }) }
    update(d => { delete d.settings.reportTemplateMap })
    const got = T.templateItems(bytes, offices)
    if (!got.labels.length) setTplNote(n => ({ ok: false, text: [n && !n.ok ? n.text : '', aiOn() ? 'وبدون الذكاء الاصطناعي لم أتعرف على جدول البنود في النموذج من شكله. أعد «حلّله بالذكاء الاصطناعي» بعد حل المشكلة أعلاه.' : 'لم أجد في النموذج جدول بنود أتعرف عليه (جدول فيه أسماء المكاتب، أو قائمة بنود بجانب كل منها خانة فارغة). فعّل الذكاء الاصطناعي من الإعدادات ليحلّل نصه.'].filter(Boolean).join(' ') }))
    else setTplNote(n => ({ ok: !n || n.ok, text: [n && !n.ok ? n.text : '', `قُرئ النموذج: ${got.labels.length} بنداً، وشكل جدوله «${SHAPE[got.shape!]}»${got.shape !== 'single' ? `، وفيه ${got.offices} من ${offices.length} مكاتب` : ''}.${aiOn() ? '' : ' للتحليل بالذكاء الاصطناعي فعّله من الإعدادات.'}`].filter(Boolean).join(' ') }))
    return got.labels
  }
  const takeTemplate = async (list: FileList | null) => {
    const f = list?.[0]; if (!f) return
    try {
      if (!/\.docx$/i.test(f.name)) throw new Error('ارفع النموذج بصيغة ‎.docx‎. إن كان ‎.doc‎ قديماً فافتحه في Word واحفظه «مستند Word (‎.docx‎)».')
      const bytes = new Uint8Array(await f.arrayBuffer()); (await import('../lib/template')).outlineOf(bytes) // refuses a file that is not a Word document before anything is stored
      const stored: DocFile = { id: uid(), name: f.name, type: f.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: f.size }
      await putFile(stored.id, f); if (tpl) await deleteFile(tpl.id).catch(() => {})
      update(d => { d.settings.reportTemplate = stored; delete d.settings.reportTemplateMap })
      const labels = await analyse(bytes); setFound(labels.length ? labels : null)
    } catch (e) { setTplNote({ ok: false, text: e instanceof Error ? e.message : String(e) }) } finally { if (tplInput.current) tplInput.current.value = '' }
  }
  const reanalyse = async () => { if (!tpl) return; const b = await getFile(tpl.id); if (!b) { setTplNote({ ok: false, text: 'ملف النموذج غير موجود على هذا الجهاز. ارفعه من جديد.' }); return } const labels = await analyse(new Uint8Array(await b.arrayBuffer())); setFound(labels.length ? labels : null) }
  /** The form's rows become the report's rows; a row already there under the same name keeps its figures. */
  const useFound = () => {
    if (!found) return
    const gone = indicators.filter(i => !found.some(l => l === i.label)).length
    if (gone && !confirm(`ستصير بنود التقرير هي بنود النموذج (${found.length}). ${gone} من البنود الحالية ليست في النموذج وستُخفى من الجدول (أرقامها تبقى محفوظة). متابعة؟`)) return
    update(d => { d.settings.indicators = found.map(label => { const it = form?.find(f => f.label === label); const old = d.settings.indicators.find(i => i.label === label)
      return { id: old?.id ?? 'i' + Math.random().toString(36).slice(2, 9), label, ...(it?.kind === 'list' ? { kind: 'list' as const, columns: it.columns } : {}) } }) })
    setFound(null); setForm(null); setTplNote({ ok: true, text: 'صارت بنود التقرير هي بنود النموذج. أدخل بيانات كل مكتب أدناه، أو ارفع تقارير المكاتب لتُقرأ على هذه البنود.' })
  }
  const dropTemplate = async () => { if (!tpl || !confirm('حذف نموذج التقرير؟ يعود تصدير Word إلى الشكل العام.')) return; await deleteFile(tpl.id).catch(() => {}); update(d => { delete d.settings.reportTemplate; delete d.settings.reportTemplateMap }); setFound(null); setTplNote(null) }
  const [exporting, setExporting] = useState('')
  const exportWord = async () => {
    if (!tpl) { download(`monthly-report-${month}.doc`, monthWord(db, month), 'application/msword'); return }
    try {
      const blob = await getFile(tpl.id); if (!blob) throw new Error('ملف النموذج غير موجود على هذا الجهاز. ارفعه من جديد.')
      const F = await import('../lib/form'); const bytes0 = new Uint8Array(await blob.arrayBuffer())
      if (F.readForm(bytes0).length) {
        // Their own form: every list into its item's table, every figure into its cell, the month into the letter's sentences.
        const lists: Record<string, string[][]> = {}, values: Record<string, string> = {}
        for (const ind of indicators) { if (ind.kind === 'list') lists[ind.label] = monthList(db, month, ind); else { const row = monthTable(db, month).find(x => x.ind.id === ind.id); if (row && row.cells.some(c => c !== undefined)) values[ind.label] = String(row.total) } }
        const r = F.fillForm(bytes0, { month, lists, values })
        await saveBlob(`التقرير-الشهري-${month}.docx`, new Blob([r.file as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
        const empty = indicators.filter(i => (i.kind === 'list' ? !lists[i.label]?.length : values[i.label] === undefined)).map(i => i.label)
        setTplNote({ ok: !r.unplaced.length, text: [`عُبّئ النموذج لشهر ${monthLabel(month)}: ${r.rows} مدخلاً في ${r.lists} قائمة، و${r.values} رقماً${r.months ? '، وعُدّل الشهر في نص الكتاب' : ''}.`, empty.length ? `بقي فارغاً (لا بيانات له هذا الشهر): ${empty.join('؛ ')}.` : '', r.unplaced.length ? `لم أجد في النموذج بنداً باسم: ${r.unplaced.join('؛ ')}.` : '', 'فقرات الصعوبات والتوصيات تبقى كما هي في النموذج؛ عدّلها في Word إن لزم.'].filter(Boolean).join(' ') })
        return
      }
      const T = await import('../lib/template'); const table = monthTable(db, month)
      const fields = { 'الشهر': monthLabel(month), 'السنة': month.slice(0, 4), 'التاريخ': today(), 'الدائرة': db.settings.office.name, 'الملاحظات': db.monthNotes[month] ?? '' }
      // First the figures, each to the cell worked out for its item and office: nothing here is left to a reader's judgement.
      const r = T.fillTemplate(bytes0, { offices, rows: table.map(x => ({ label: x.ind.label, cells: x.cells, total: x.total })), fields }, db.settings.reportTemplateMap)
      let file = r.file, placed = r.placed; const said: string[] = []
      // Then, with the AI on, what is still empty: figures it can match by meaning, and the offices' own words gathered under the form's headings.
      if (aiOn()) try {
        setExporting('يُكمل الذكاء الاصطناعي تعبئة النموذج من تقارير المكاتب…')
        const ai = await import('../lib/ai')
        const data = { 'الشهر': monthLabel(month), 'السنة': month.slice(0, 4), 'تاريخ اليوم': today(), 'الدائرة': db.settings.office.name, 'السلطة': db.settings.office.authority || undefined, 'ملاحظات الدائرة': db.monthNotes[month] || undefined,
          'البنود': table.map(x => ({ 'البند': x.ind.label, 'المجموع': x.total, 'المكاتب': Object.fromEntries(offices.map((o, i) => [o, x.cells[i]]).filter(([, v]) => v !== undefined)) })),
          'ما كتبته المكاتب': offices.map(o => { const rep = reportFor(db, o, month); return rep && (rep.written?.length || rep.notes) ? { 'المكتب': o, 'نصوص': rep.written ?? [], 'ملاحظات': rep.notes } : undefined }).filter(Boolean),
          'مكاتب لم يرد تقريرها': missingOffices(db, month) }
        const plan = await ai.planFill(T.outlineOf(file), data)
        const { keep, dropped } = T.safeFills(plan.cells, table.flatMap(x => [x.total, ...x.cells.filter((c): c is number => c !== undefined)]))
        const done = T.applyFills(file, keep, plan.blanks); file = done.file; placed += done.placed
        said.push(`أكمل الذكاء الاصطناعي ${done.placed} خانة من تقارير المكاتب`)
        if (dropped.length) said.push(`ورُفض ${dropped.length} رقماً اقترحه وليس من أرقام الشهر`)
        if (plan.remarks.trim()) said.push(`بقي فارغاً: ${plan.remarks.trim()}`)
      } catch (e) { said.push(`تعذّر إكمال التعبئة بالذكاء الاصطناعي (${e instanceof Error ? e.message : String(e)})؛ صُدّر بالأرقام فقط`) } finally { setExporting('') }
      await saveBlob(`التقرير-الشهري-${month}.docx`, new Blob([file as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
      const gaps = [r.missingItems.length ? `بنود لها أرقام ولم أجد خانتها في النموذج: ${r.missingItems.join('، ')}` : '', r.missingOffices.length ? `مكاتب ليس لها خانة في النموذج: ${r.missingOffices.join('، ')}` : ''].filter(Boolean)
      setTplNote(placed ? { ok: !gaps.length || aiOn(), text: [`عُبّئ النموذج: ${placed} خانة.`, ...said.map(x => x + '.'), gaps.length && !aiOn() ? 'لم يُوضع: ' + gaps.join('؛ ') + '.' : '', 'راجع الملف قبل اعتماده.'].filter(Boolean).join(' ') } : { ok: false, text: ['صُدّر النموذج كما هو: لم أجد فيه خانات أعبّئها.', ...said].join(' ') })
    } catch (e) { setExporting(''); setTplNote({ ok: false, text: e instanceof Error ? e.message : String(e) }) }
  }
  // Items that take entries, not one figure: each office's blocks, with the columns the form gives the item.
  const listItems = indicators.filter(i => i.kind === 'list'); const [listOffice, setListOffice] = useState('')
  const town = (o: string) => o.replace(/^مكتب\s+(?:تسوية\s+)?/, '')
  const setEntry = (o: string, ind: Indicator, at: number, col: number, v: string) => update(d => { const r = ensure(d, o, month); const rows = ((r.lists ??= {})[ind.id] ??= []); (rows[at] ??= (ind.columns ?? []).map(() => ''))[col] = v })
  const addEntry = (o: string, ind: Indicator) => update(d => { const r = ensure(d, o, month); ((r.lists ??= {})[ind.id] ??= []).push((ind.columns ?? ['']).map((c, i) => (i === 0 && /بلد|قري|موقع/.test(c) ? town(o) : ''))) })
  const dropEntry = (o: string, ind: Indicator, at: number) => update(d => { const r = d.reports.find(x => x.office === o && x.month === month); r?.lists?.[ind.id]?.splice(at, 1) })
  const [edit, setEdit] = useState(false); const [overwrite, setOverwrite] = useState(false)
  /** Read from the last upload but not placed yet: rows the form does not have, and reports whose office is not in the list. */
  const [extras, setExtras] = useState<ReturnType<typeof collectExtras>>([]); const [strays, setStrays] = useState<(ReadReport & { asWritten: string; stored?: DocFile })[]>([])
  const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)

  /** What one uploaded file holds: one report or several, each with the pages it came from when they are known. */
  const readOne = async (f: File, say: (m: string) => void, out: string[]): Promise<(ReadReport & { asWritten?: string; firstPage?: number; lastPage?: number; byAi: boolean; noMonth?: boolean })[]> => {
    const { pageCount } = await import('../lib/pdfsplit'); const pages = isPdf(f) ? await pageCount(f).catch(() => 1) : 1
    if (aiOn()) try {
      say(pages > 2 ? `القراءة بالذكاء الاصطناعي (${pages} صفحة)…` : 'القراءة بالذكاء الاصطناعي…')
      const lib = await import('../lib/ai'); const got = lib.reportsFromAi(await lib.readReports(f, offices, indicators, pages, say), offices, indicators, pages)
      if (!got.length) out.push(`${f.name}: لم يجد الذكاء الاصطناعي تقريراً في الملف.`)
      for (const g of got) if (g.doubts) out.push(`${g.office ?? g.officeAsWritten ?? f.name}: غير مؤكد — ${g.doubts}`)
      return got.map(g => ({ office: g.office ?? '', asWritten: g.officeAsWritten, month: g.month ?? month, noMonth: !g.month, values: g.values, lists: g.lists, extra: g.extra, written: g.written, notes: g.notes, firstPage: g.firstPage, lastPage: g.lastPage, byAi: true }))
    } catch (e) { out.push(`${f.name}: ${e instanceof Error ? e.message : String(e)} قُرئ على الجهاز بدلاً من ذلك.`) }
    const { readFile } = await import('../lib/reader')
    if (pages <= 2) { const text = (await readFile(f, say, false, 'table')).text; const m = detectMonth(text); return [{ office: detectOffice(text, offices) ?? '', month: m ?? month, noMonth: !m, values: suggestValues(text, indicators), byAi: false }] }
    // Several offices in one scan, read on the device: each page is read by itself and given to the office its heading names.
    const { splitPdf } = await import('../lib/pdfsplit'); const singles = await splitPdf(f, Array.from({ length: pages }, (_, k) => ({ firstPage: k + 1, lastPage: k + 1 })))
    const texts: string[] = []; for (const [k, one] of singles.entries()) texts.push((await readFile(one, m => say(`صفحة ${k + 1} من ${pages}: ${m}`), false, 'table').catch(() => ({ text: '' }))).text)
    const { groups, orphan } = groupPages(texts, offices)
    if (orphan.length) out.push(`${f.name}: الصفحات ${orphan.join('، ')} لم يُعرف مكتبها فتُركت.`)
    return groups.map(g => { const m = detectMonth(g.text); return { office: g.office, month: m ?? month, noMonth: !m, values: suggestValues(g.text, indicators), firstPage: g.firstPage, lastPage: g.lastPage, byAi: false } })
  }

  const scan = async (list: FileList | null) => {
    const files = [...(list ?? [])]; if (!files.length) return
    const out: string[] = []; const placed: ReadReport[] = []; const lost: (ReadReport & { asWritten: string; stored?: DocFile })[] = []; let lastMonth = ''; const work = structuredClone(db)
    try {
      for (const [i, f] of files.entries()) {
        const prefix = files.length > 1 ? `(${i + 1} من ${files.length}) ` : ''
        let found: Awaited<ReturnType<typeof readOne>> = []
        try { found = await readOne(f, m => setBusy(prefix + m), out) } catch (e) { out.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`); continue }
        // An office whose name is written a little differently from the list is still that office.
        for (const r of found) if (!r.office && r.asWritten) r.office = detectOffice(r.asWritten, offices) ?? ''
        // The reports of one file are for one month: a report that does not state its month takes the month the others state.
        const stated = found.filter(r => !r.noMonth).map(r => r.month); const common = stated.sort((a, b) => stated.filter(x => x === b).length - stated.filter(x => x === a).length)[0]
        if (common) for (const r of found) if (r.noMonth) { r.month = common; r.noMonth = false }
        // Each office keeps its own pages of a combined scan; when the pages are not known the whole file is kept with each.
        const spans = found.filter(r => r.firstPage && r.lastPage); let parts: File[] | undefined
        if (isPdf(f) && found.length > 1 && spans.length === found.length) try {
          const { planLetters, splitPdf } = await import('../lib/pdfsplit'); const pages = await (await import('../lib/pdfsplit')).pageCount(f)
          const plan = planLetters(spans.map(r => ({ firstPage: r.firstPage!, lastPage: r.lastPage! })), pages); if (plan && plan.length === found.length) parts = await splitPdf(f, plan)
        } catch { parts = undefined }
        let whole: DocFile | undefined
        for (const [k, r] of found.slice().sort((a, b) => (a.firstPage ?? 0) - (b.firstPage ?? 0)).entries()) {
          if (!r.office && !Object.keys(r.values).length && !r.extra?.length) { out.push(`${f.name}: لم أتعرّف على المكتب، ولم أجد أرقاماً. أدخلها يدوياً في الجدول.`); continue }
          let stored: DocFile
          if (parts) { const part = parts[k]; stored = { id: uid(), name: `${r.office || r.asWritten || 'تقرير'} — ${monthLabel(r.month)} (ص ${r.firstPage}${r.lastPage! > r.firstPage! ? `–${r.lastPage}` : ''}).pdf`, type: part.type, size: part.size }; await putFile(stored.id, part) }
          else { if (!whole) { whole = { id: uid(), name: f.name, type: f.type, size: f.size }; await putFile(whole.id, f) } stored = whole }
          if (!r.office) { lost.push({ ...r, asWritten: r.asWritten || f.name, stored }); continue }
          // The count for the message is worked out on a copy: the store applies its own update a moment later.
          const res = applyReport(work, r, overwrite)
          update(d => { const a = applyReport(d, r, overwrite); if (!a.report.files.some(x => x.id === stored.id)) a.report.files.push(stored) })
          placed.push(r); lastMonth = r.month
          out.push(`${r.office} — ${monthLabel(r.month)}${r.firstPage ? ` (ص ${r.firstPage}${r.lastPage! > r.firstPage ? `–${r.lastPage}` : ''})` : ''}: قُرئ ${Object.keys(r.values).length + Object.keys(r.lists ?? {}).length} من ${indicators.length} بنود${Object.keys(r.lists ?? {}).length ? ` (${Object.values(r.lists ?? {}).reduce((a, x) => a + x.length, 0)} مدخلاً في القوائم)` : ''}${r.byAi ? ' بالذكاء الاصطناعي' : ''}${res.kept ? `، وأُبقي ${res.kept} رقماً أدخلته أنت يخالف المقروء` : ''}${r.noMonth ? ' (لم أجد الشهر في التقرير فوضعته في الشهر المعروض)' : ''}.`)
        }
      }
      // The month to show and to check for missing offices is the one most of the uploaded reports are for.
      const months = placed.map(p => p.month); lastMonth = months.slice().sort((a, b) => months.filter(x => x === b).length - months.filter(x => x === a).length)[0] ?? ''
      const absent = lastMonth ? offices.filter(o => !placed.some(p => p.office === o && p.month === lastMonth)) : []
      if (placed.length > 1 && absent.length) out.push(`لم يظهر في المرفوع تقرير ${monthLabel(lastMonth)} لـ: ${absent.join('، ')}.`)
      setExtras(collectExtras(placed, indicators)); setStrays(lost)
      if (lastMonth) setMonth(lastMonth)
    } finally { setBusy(''); setLog(out); if (file.current) file.current.value = '' }
  }
  const takeExtra = (x: (typeof extras)[number]) => { update(d => { const id = addIndicator(d, x.label); for (const c of x.cells) applyReport(d, { office: c.office, month: c.month, values: { [id]: c.value } }) }); setExtras(extras.filter(e => e !== x)) }
  const takeStray = (x: (typeof strays)[number], office: string, add: boolean) => {
    update(d => { if (add && !d.settings.offices.includes(office)) d.settings.offices.push(office); const a = applyReport(d, { ...x, office }, overwrite); if (x.stored && !a.report.files.some(f => f.id === x.stored!.id)) a.report.files.push(x.stored) })
    setExtras(e => [...e, ...collectExtras([{ ...x, office }], indicators).filter(n => !e.some(o => o.label === n.label))]); setStrays(strays.filter(s => s !== x))
  }
  const removeFile = async (r: MonthlyReport, f: DocFile) => {
    if (!db.reports.some(o => o.id !== r.id && o.files.some(x => x.id === f.id))) await deleteFile(f.id).catch(() => {}) // a combined scan is shared by the offices in it
    update(d => { const x = d.reports.find(y => y.id === r.id)!; x.files = x.files.filter(y => y.id !== f.id) })
  }
  // Editing the form by hand: its rows and the offices' columns.
  const renameRow = (id: string, label: string) => update(d => { const i = d.settings.indicators.find(x => x.id === id); if (i && label.trim()) i.label = label.trim() })
  const removeRow = (id: string, label: string) => { if (confirm(`حذف البند «${label}» من التقرير؟ أرقامه في كل الشهور تُحذف معه.`)) update(d => { d.settings.indicators = d.settings.indicators.filter(x => x.id !== id); for (const r of d.reports) delete r.values[id] }) }
  const addRow = () => { const label = prompt('اسم البند الجديد'); if (label?.trim()) update(d => { addIndicator(d, label) }) }
  const addOffice = () => { const name = prompt('اسم المكتب الجديد')?.trim(); if (name) update(d => { if (!d.settings.offices.includes(name)) d.settings.offices.push(name) }) }
  const editOffice = (o: string) => { const name = prompt('اسم المكتب', o); if (name !== null && name.trim() !== o) update(d => { if (!renameOffice(d, o, name)) alert('الاسم فارغ أو مستعمل لمكتب آخر.') }) }
  const removeOffice = (o: string) => { if (confirm(`حذف «${o}» من جدول التقارير؟ تقاريره المحفوظة تبقى وتعود إن أضفت المكتب بالاسم نفسه.`)) update(d => { d.settings.offices = d.settings.offices.filter(x => x !== o) }) }
  const clearOffice = (o: string) => { if (confirm(`مسح أرقام ${o} لشهر ${monthLabel(month)}؟ الملفات والملاحظات تبقى.`)) update(d => { const r = d.reports.find(x => x.office === o && x.month === month); if (r) r.values = {} }) }
  const rows = monthTable(db, month), missing = missingOffices(db, month)
  const years = [...new Set([year, today().slice(0, 4), ...db.reports.map(r => r.month.slice(0, 4))])].sort().reverse()

  return <>
    <div className="pagehead"><h1>📊 التقارير الشهرية والسنوية</h1>
      <div className="tabs noprint" role="tablist"><button role="tab" aria-selected={tab === 'month'} className={tab === 'month' ? 'on' : ''} onClick={() => setTab('month')}>شهري</button><button role="tab" aria-selected={tab === 'year'} className={tab === 'year' ? 'on' : ''} onClick={() => setTab('year')}>سنوي</button></div>
    </div>

    {tab === 'month' ? <>
      <Section title={`تقرير ${monthLabel(month)}`} actions={<span className="noprint inline wrap">
        <input type="month" aria-label="الشهر" value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
        <button className="btn small" onClick={() => download(`monthly-${month}.csv`, monthCsv(db, month), 'text/csv;charset=utf-8')}>Excel</button>
        <button className="btn small primary" title={tpl ? 'يُعبّأ نموذجكم بأرقام الشهر' : 'تقرير بالشكل العام؛ ارفع نموذجكم ليُعبّأ هو'} disabled={!!exporting} onClick={exportWord}>{exporting ? '…' : tpl ? 'Word (نموذجنا)' : 'Word'}</button>
        <button className="btn small" onClick={() => printPage(`التقرير-الشهري-${month}`)}>🖨️</button></span>}>
        {missing.length > 0 && <p className="todo">لم يرد بعد تقرير: {missing.join('، ')}.</p>}
        <div className="inline wrap noprint">
          <span className="muted">اكتب الأرقام في الخانات مباشرة، أو عدّل أي رقم مقروء؛ يُحفظ فوراً.</span>
          <label className="check"><input type="checkbox" checked={edit} onChange={e => setEdit(e.target.checked)} /><span>✏️ تعديل البنود والمكاتب</span></label>
          {edit && <><button className="btn small primary" onClick={addRow}>＋ بند</button><button className="btn small" onClick={addOffice}>＋ مكتب</button></>}
        </div>
        <div className="scroll"><table className="edit grid"><thead><tr><th>البند</th>{offices.map(o => <th key={o}>{o}{edit && <span className="noprint"> <button className="btn small" aria-label={`تعديل اسم ${o}`} onClick={() => editOffice(o)}>✏️</button><button className="btn small danger" aria-label={`حذف ${o}`} onClick={() => removeOffice(o)}>✕</button></span>}</th>)}<th>المجموع</th></tr></thead><tbody>
          {rows.map(r => <tr key={r.ind.id}><th scope="row">{edit ? <span className="inline"><input aria-label={`اسم البند ${r.ind.label}`} defaultValue={r.ind.label} key={r.ind.label} onBlur={e => renameRow(r.ind.id, e.target.value)} /><button className="btn small danger" aria-label={`حذف البند ${r.ind.label}`} onClick={() => removeRow(r.ind.id, r.ind.label)}>✕</button></span> : r.ind.label}</th>
            {offices.map((o, i) => <td key={o}><input className="num" inputMode="numeric" aria-label={`${r.ind.label} — ${o}`} value={r.cells[i] ?? ''} onChange={e => setValue(o, r.ind.id, e.target.value)} /></td>)}
            <td className="total">{r.total}</td></tr>)}
        </tbody></table></div>
        {listItems.length > 0 && !rows.length && <p className="muted">بنود نموذجكم كلها قوائم؛ أدخلها في قسم «قوائم الأحواض» أدناه.</p>}
        {!indicators.length && <p className="muted">لا بنود بعد. فعّل «تعديل البنود والمكاتب» ثم «＋ بند»، أو ارفع تقارير المكاتب ليقترح التطبيق بنودها.</p>}
      </Section>

      {listItems.length > 0 && <Section title="📋 قوائم التقرير (أحواض كل مكتب)" note="هذه بنود النموذج التي تُدرج فيها مدخلات لا رقم واحد. أدخل لكل مكتب مدخلاته، أو ارفع تقارير المكاتب ليقرأها الذكاء الاصطناعي ويضعها هنا، ثم عدّل ما يلزم. عند التصدير تُجمع مدخلات المكاتب كلها في جدول كل بند.">
        <div className="inline wrap noprint"><label className="field narrow"><span>اعرض</span><select value={listOffice} onChange={e => setListOffice(e.target.value)}><option value="">كل المكاتب</option>{offices.map(o => <option key={o}>{o}</option>)}</select></label></div>
        {listItems.map(ind => { const all = offices.filter(o => !listOffice || o === listOffice).flatMap(o => (reportFor(db, o, month)?.lists?.[ind.id] ?? []).map((cells, at) => ({ o, at, cells }))); const cols = ind.columns ?? ['']
          return <div key={ind.id} className="listitem"><h3>{ind.label} <span className="pill">{monthList(db, month, ind).length}</span></h3>
            <div className="scroll"><table className="edit grid"><thead><tr><th>المكتب</th>{cols.map((c, i) => <th key={i}>{c}</th>)}<th></th></tr></thead><tbody>
              {all.map(e => <tr key={e.o + e.at}><th scope="row">{e.o}</th>{cols.map((c, i) => <td key={i}><input aria-label={`${ind.label} — ${e.o} — ${c} ${e.at + 1}`} value={e.cells[i] ?? ''} onChange={ev => setEntry(e.o, ind, e.at, i, ev.target.value)} /></td>)}
                <td className="rowact"><button className="btn small danger noprint" aria-label={`حذف المدخل ${e.at + 1} من ${e.o}`} onClick={() => dropEntry(e.o, ind, e.at)}>✕</button></td></tr>)}
              {!all.length && <tr><td colSpan={cols.length + 2} className="muted">لا مدخلات لهذا الشهر.</td></tr>}
            </tbody></table></div>
            <div className="inline wrap noprint">{offices.filter(o => !listOffice || o === listOffice).map(o => <button key={o} className="btn small" onClick={() => addEntry(o, ind)}>＋ {o}</button>)}</div>
          </div> })}
      </Section>}

      <Section title="📄 نموذج التقرير (Word)" note="ارفع نموذج التقرير الشهري الفارغ المعتمد عندكم. يحلّل الذكاء الاصطناعي نصه (إن كان مفعّلاً) فيأخذ بنوده لتكون هي ما يُقرأ من تقارير المكاتب، وعند التصدير يعبّئ النموذج نفسه بأرقام الشهر، كلٌّ في خانته، دون تغيير شكله.">
        <div className="inline wrap noprint">
          <input ref={tplInput} type="file" hidden accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => takeTemplate(e.target.files)} />
          <button className="btn primary" onClick={() => tplInput.current?.click()}>{tpl ? 'استبدل النموذج…' : '📎 ارفع النموذج الفارغ (‎.docx‎)…'}</button>
          {tpl && <><span className="fname">{tpl.name}</span><button className="btn small" onClick={async () => { const b = await getFile(tpl.id); if (b) await saveBlob(tpl.name, b); else setTplNote({ ok: false, text: 'ملف النموذج غير موجود على هذا الجهاز.' }) }}>نزّله</button>
            <button className="btn small" onClick={reanalyse}>{aiOn() ? '✨ حلّله بالذكاء الاصطناعي' : 'اعرض بنوده'}</button>
            <button className="btn small danger" onClick={dropTemplate}>حذف</button></>}
        </div>
        {exporting && <p className="reading" role="status"><span className="spin" aria-hidden />{exporting}</p>}
        {tplNote && <p className={tplNote.ok ? 'note' : 'todo'} role="status">{tplNote.text}</p>}
        {found && <div className="todo noprint"><b>بنود النموذج ({found.length})</b><ol className="plain">{found.map(l => { const it = form?.find(f => f.label === l); return <li key={l}>{l}{it ? (it.kind === 'list' ? ` — قائمة: ${it.columns!.join(' | ')}` : ' — رقم واحد') : ''}{indicators.some(i => i.label === l) ? '' : ' — جديد'}</li> })}</ol>
          <div className="inline wrap"><button className="btn primary" onClick={useFound}>اجعلها بنود التقرير</button><button className="btn" onClick={() => setFound(null)}>ليس الآن</button></div></div>}
        {tpl && <p className="muted">يمكن أن تكتب في النموذج بين قوسين معقوفين: {'{الشهر}'} {'{السنة}'} {'{التاريخ}'} {'{الدائرة}'} {'{الملاحظات}'} فتُستبدل عند التصدير.</p>}
      </Section>

      <Section title="رفع تقارير المكاتب" note={aiOn() ? 'ارفع ملفاً واحداً فيه تقارير المكاتب كلها (كل مكتب صفحتان مثلاً)، أو ملفاً لكل مكتب. يقرؤه الذكاء الاصطناعي، يفصل تقرير كل مكتب، ويضع أرقامه في الجدول ثم يراجعها مرة ثانية. راجع الأرقام بعده وعدّل ما يلزم بيدك.' : 'ارفع ملفاً واحداً فيه تقارير المكاتب كلها، أو ملفاً لكل مكتب. التطبيق يتعرّف على المكتب من رأس كل صفحة ويضع الأرقام التي يجدها بجانب أسماء البنود. القراءة أدق بكثير بتفعيل الذكاء الاصطناعي من الإعدادات.'}>
        <div className="inline wrap noprint">
          <input ref={file} type="file" hidden multiple accept="application/pdf,image/*" onChange={e => scan(e.target.files)} />
          <button className="btn primary" disabled={!!busy} onClick={() => file.current?.click()}>📥 ارفع تقارير المكاتب…</button>
          <label className="check"><input type="checkbox" checked={overwrite} onChange={e => setOverwrite(e.target.checked)} /><span>استبدل الأرقام الموجودة بالمقروءة</span></label>
          {busy && <span className="reading" role="status"><span className="spin" aria-hidden />{busy}</span>}
        </div>
        {log.length > 0 && <ul className="plain" role="status">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
        {strays.length > 0 && <div className="todo noprint"><b>تقارير لم يُعرف مكتبها</b>
          {strays.map((x, i) => <div key={i} className="inline wrap"><span>«{x.asWritten}» — {monthLabel(x.month)} — {Object.keys(x.values).length} بنود مقروءة:</span>
            <select aria-label={`مكتب ${x.asWritten}`} defaultValue="" onChange={e => e.target.value && takeStray(x, e.target.value, false)}><option value="">ضعه في مكتب…</option>{offices.map(o => <option key={o}>{o}</option>)}</select>
            <button className="btn small" onClick={() => takeStray(x, x.asWritten, true)}>أضفه مكتباً جديداً باسمه</button>
            <button className="btn small danger" onClick={() => setStrays(strays.filter(s => s !== x))}>تجاهله</button></div>)}
        </div>}
        {extras.length > 0 && <div className="todo noprint"><b>بنود في التقارير ليست في جدولك ({extras.length})</b>
          <p className="muted">هذه بنود وردت في نموذج المكاتب ولم تكن ضمن بنود التقرير. أضف ما تريده فيصير صفاً في الجدول بأرقام المكاتب المقروءة.</p>
          <ul className="rows">{extras.map(x => <li key={x.label}><div className="srow"><span className="rmain"><b>{x.label}</b><small>{x.cells.map(c => `${c.office}: ${c.value}`).join(' — ')}</small></span>
            <button className="btn small primary" onClick={() => takeExtra(x)}>أضفه بنداً</button><button className="btn small danger" aria-label={`تجاهل ${x.label}`} onClick={() => setExtras(extras.filter(e => e !== x))}>✕</button></div></li>)}</ul>
          <button className="btn" onClick={() => { for (const x of extras) update(d => { const id = addIndicator(d, x.label); for (const c of x.cells) applyReport(d, { office: c.office, month: c.month, values: { [id]: c.value } }) }); setExtras([]) }}>أضف الكل</button>
        </div>}
        <div className="cols">{offices.map(o => { const r = reportFor(db, o, month); return <div key={o} className="officebox">
          <b>{o}</b> {r ? <span className="tag ok">ورد</span> : <span className="tag warn">لم يرد</span>}
          <ul className="files">{(r?.files ?? []).map(f => <li key={f.id}><span className="fname">{f.name}</span>
            <button className="btn small" onClick={async () => { const b = await getFile(f.id); if (b) await openBlob(f.name, b); else setLog(['الملف غير موجود على هذا الجهاز.']) }}>فتح</button>
            <button className="btn small danger noprint" aria-label={`حذف ${f.name}`} onClick={() => removeFile(r!, f)}>✕</button></li>)}</ul>
          {r && Object.keys(r.values).length > 0 && <button className="btn small noprint" onClick={() => clearOffice(o)}>امسح أرقامه لهذا الشهر</button>}
          {(r?.written ?? []).map((w, k) => <details key={k}><summary>{w.label}</summary><p className="muted">{w.text}</p></details>)}
          <textarea rows={2} aria-label={`ملاحظات ${o}`} placeholder="ملاحظات المكتب" value={r?.notes ?? ''} onChange={e => update(d => { ensure(d, o, month).notes = e.target.value || undefined })} />
        </div> })}</div>
      </Section>

      <Section title="ملاحظات الدائرة على هذا الشهر" note="تظهر في آخر التقرير عند تصديره إلى Word أو طباعته.">
        <textarea className="doctext" rows={5} aria-label="ملاحظات الدائرة" value={db.monthNotes[month] ?? ''} onChange={e => update(d => { if (e.target.value) d.monthNotes[month] = e.target.value; else delete d.monthNotes[month] })} />
      </Section>
    </> : <Section title={`التقرير السنوي ${year}${office ? ` — ${office}` : ' — كل المكاتب'}`} actions={<span className="noprint inline wrap">
        <select aria-label="السنة" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select>
        <select aria-label="المكتب" value={office} onChange={e => setOffice(e.target.value)}><option value="">كل المكاتب</option>{offices.map(o => <option key={o}>{o}</option>)}</select>
        <button className="btn small" onClick={() => download(`yearly-${year}.csv`, yearCsv(db, year, office), 'text/csv;charset=utf-8')}>Excel</button>
        <button className="btn small" onClick={() => printPage(`التقرير-السنوي-${year}`)}>🖨️</button></span>}>
      <div className="scroll"><table className="shares grid"><thead><tr><th>البند</th>{MONTH_NAME.map(m => <th key={m}>{m}</th>)}<th>المجموع</th></tr></thead><tbody>
        {yearTable(db, year, office).map(r => <tr key={r.ind.id}><td>{r.ind.label}</td>{r.months.map((v, i) => <td key={i}>{v ?? '—'}</td>)}<td className="total">{r.total}</td></tr>)}
      </tbody></table></div>
    </Section>}
  </>
}
