import { useEffect, useRef, useState } from 'react'
import { today } from './lib/archive'
import { EXAMPLES, ask, type Action, type Answer } from './lib/assistant'
import { isDesktopApp, isNative } from './native'
import { go, useStore } from './state'

interface Msg { who: 'me' | 'app'; text: string; actions?: Action[] }
// The browser's speech recogniser; absent in Firefox and some embedded browsers.
type Recognizer = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const SR = (): (new () => Recognizer) | undefined => { const w = window as unknown as Record<string, unknown>; return (w.SpeechRecognition ?? w.webkitSpeechRecognition) as (new () => Recognizer) | undefined }
const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'المتصفح منع الميكروفون. اسمح به من إعدادات الموقع ثم أعد المحاولة.', 'service-not-allowed': 'خدمة التعرّف على الصوت غير متاحة في هذا المتصفح.',
  'no-speech': 'لم أسمع صوتاً. حاول مرة أخرى.', network: 'التعرّف على الصوت يحتاج اتصالاً بالإنترنت.', 'audio-capture': 'لم يُعثر على ميكروفون.',
}

export default function Assistant() {
  const { db, update } = useStore()
  const [open, setOpen] = useState(false)
  const [log, setLog] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [speak, setSpeak] = useState(() => { try { return localStorage.getItem('aradi-speak') !== '0' } catch { return true } })
  const rec = useRef<Recognizer | null>(null), end = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null)
  const canListen = !!SR() && !isDesktopApp(), canSpeak = 'speechSynthesis' in window

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [log, open])
  useEffect(() => () => { rec.current?.abort(); if (canSpeak) speechSynthesis.cancel() }, [canSpeak])

  const say = (t: string) => {
    if (!canSpeak) return
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(t.replace(/[•#]/g, ' ').replace(/(\d+)\/(\d+)/g, '$1 على $2')); u.lang = 'ar'
    const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('ar')); if (voice) u.voice = voice
    speechSynthesis.speak(u)
  }
  const send = (question: string, spoken = false) => {
    const q = question.trim(); if (!q) return
    let a: Answer
    try { a = ask(db, q, today()) } catch (e) { a = { text: 'تعذّر تنفيذ الطلب: ' + (e instanceof Error ? e.message : String(e)), actions: [] } }
    setLog(l => [...l, { who: 'me', text: q }, { who: 'app', text: a.text, actions: a.actions }]); setText('')
    if (spoken && speak) say(a.text)
    if (a.go !== undefined) go(a.go)
  }
  const listen = () => {
    if (listening) { rec.current?.stop(); return }
    const Ctor = SR(); if (!Ctor) return
    if (canSpeak) speechSynthesis.cancel()
    const r = new Ctor(); rec.current = r; r.lang = 'ar-PS'; r.interimResults = true; r.continuous = false
    let finalText = ''
    r.onresult = e => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setText(t); if (e.results[e.results.length - 1].isFinal) finalText = t }
    r.onerror = e => { setListening(false); if (e.error !== 'aborted') setLog(l => [...l, { who: 'app', text: MIC_ERRORS[e.error] ?? `تعذّر الاستماع (${e.error}).` }]) }
    r.onend = () => { setListening(false); if (finalText.trim()) send(finalText, true) }
    try { r.start(); setListening(true) } catch { setListening(false) }
  }
  const run = (a: Action) => {
    if (a.do?.type === 'replied') {
      const id = a.do.docId
      update(d => { const doc = d.docs.find(x => x.id === id); if (doc) { doc.replied = true; doc.repliedAt = today() } })
      setLog(l => [...l, { who: 'app', text: 'تم: عُلِّم الكتاب «تم الرد» بتاريخ اليوم.', actions: [{ label: 'فتح الكتاب', href: '#/doc/' + id }] }])
    } else if (a.href) { location.hash = a.href; if (matchMedia('(max-width: 640px)').matches) setOpen(false) }
  }
  const toggleSpeak = () => { const v = !speak; setSpeak(v); if (!v && canSpeak) speechSynthesis.cancel(); try { localStorage.setItem('aradi-speak', v ? '1' : '0') } catch { /* storage blocked */ } }

  if (!open) return <button className="fab noprint" onClick={() => { setOpen(true); setTimeout(() => input.current?.focus(), 50) }} aria-label="افتح المساعد: بحث وأوامر بالكتابة أو الصوت"><span aria-hidden>🎙️</span> المساعد</button>
  return <aside className="assistant noprint" aria-label="المساعد">
    <header>
      <b>🎙️ المساعد</b>
      {canSpeak && <button className="btn small" onClick={toggleSpeak} aria-pressed={speak} title="قراءة الجواب بصوت عند السؤال بالصوت">{speak ? '🔊 ينطق' : '🔇 صامت'}</button>}
      <button className="btn small" onClick={() => { rec.current?.abort(); if (canSpeak) speechSynthesis.cancel(); setOpen(false) }} aria-label="إغلاق المساعد">✕</button>
    </header>
    <div className="chat" role="log" aria-live="polite">
      {!log.length && <div className="hello">
        <p>اسألني بالكتابة{canListen ? ' أو بالصوت' : ''} عن أي شيء في بياناتك: قطعة، شخص، كتاب، موعد.</p>
        <div className="chips">{EXAMPLES.map(e => <button key={e} onClick={() => send(e)}>{e}</button>)}</div>
        {!canListen && <p className="muted">{isNative() ? 'الأوامر الصوتية غير متاحة داخل تطبيق الأندرويد بعد؛ اكتب سؤالك، أو استعمل لوحة المفاتيح الصوتية 🎤 في جوالك.' : isDesktopApp() ? 'الأوامر الصوتية غير متاحة في برنامج الويندوز؛ اكتب سؤالك. الصوت يعمل في نسخة الرابط على Chrome أو Edge.' : 'الأوامر الصوتية غير مدعومة في هذا المتصفح. استعمل Chrome أو Edge.'}</p>}
      </div>}
      {log.map((m, i) => <div key={i} className={'bubble ' + m.who}>
        <p>{m.text}</p>
        {m.actions && m.actions.length > 0 && <div className="acts">{m.actions.map((a, k) => <button key={k} className={'btn small' + (a.do ? ' primary' : '')} onClick={() => run(a)}>{a.label}</button>)}</div>}
      </div>)}
      <div ref={end} />
    </div>
    <form onSubmit={e => { e.preventDefault(); send(text) }}>
      {canListen && <button type="button" className={'mic' + (listening ? ' on' : '')} onClick={listen} aria-pressed={listening} aria-label={listening ? 'أوقف الاستماع' : 'تكلّم'}>{listening ? '⏹' : '🎤'}</button>}
      <input ref={input} value={text} onChange={e => setText(e.target.value)} placeholder={listening ? 'أستمع…' : 'اكتب سؤالك أو أمرك'} aria-label="سؤالك" />
      <button className="btn primary" disabled={!text.trim()}>إرسال</button>
    </form>
  </aside>
}
