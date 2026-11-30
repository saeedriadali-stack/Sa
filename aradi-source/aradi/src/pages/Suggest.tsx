import { useEffect, useRef, useState } from 'react'
import { devContact, devName, inboxUrl, useAuth } from '../auth'
import { deleteFile, getFile, putFile } from '../lib/files'
import { SUGGESTION, audioExt, deliver, describe, loadOutbox, saveOutbox, type Sender, type Suggestion, type SuggestionKind } from '../lib/outbox'
import { uid } from '../lib/store'
import { shareOut } from '../native'
import { Field, Section } from '../ui'

const MAX_SECONDS = 180
export const senderOf = (auth: ReturnType<typeof useAuth>): Sender => ({ name: auth.grant.name, device: auth.device, office: auth.profile.office, phone: auth.profile.phone })

/** Deliver whatever is waiting, now and whenever the connection comes back. Mounted once for the whole app. */
export function useOutboxDelivery() {
  const auth = useAuth()
  useEffect(() => {
    const inbox = inboxUrl(); if (!inbox) return
    const run = () => { if (navigator.onLine && loadOutbox().some(s => s.status === 'pending')) void deliver(inbox, senderOf(auth)) }
    run(); addEventListener('online', run); const timer = setInterval(run, 5 * 60_000)
    return () => { removeEventListener('online', run); clearInterval(timer) }
  }, [auth.device]) // eslint-disable-line react-hooks/exhaustive-deps
}

export default function Suggest() {
  const auth = useAuth(); const from = senderOf(auth); const inbox = inboxUrl()
  const [list, setList] = useState<Suggestion[]>(loadOutbox)
  const [kind, setKind] = useState<SuggestionKind>('idea'); const [text, setText] = useState(''); const [where, setWhere] = useState('')
  const [clip, setClip] = useState<{ blob: Blob; seconds: number; url: string } | null>(null)
  const [recording, setRecording] = useState(0); const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null); const [sending, setSending] = useState(false)
  const rec = useRef<MediaRecorder | null>(null), tick = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const store = (next: Suggestion[]) => { saveOutbox(next); setList(next) }
  useEffect(() => { const on = () => setList(loadOutbox()); addEventListener('aradi-outbox', on); return () => { removeEventListener('aradi-outbox', on); clearInterval(tick.current); if (rec.current?.state === 'recording') rec.current.stop() } }, [])
  const canRecord = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

  const start = async () => {
    setNote(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const r = new MediaRecorder(stream); rec.current = r; const chunks: Blob[] = []; const began = Date.now()
      r.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      r.onstop = () => { stream.getTracks().forEach(t => t.stop()); clearInterval(tick.current); setRecording(0); const blob = new Blob(chunks, { type: r.mimeType || 'audio/webm' }); if (blob.size) setClip({ blob, seconds: Math.max(1, Math.round((Date.now() - began) / 1000)), url: URL.createObjectURL(blob) }) }
      r.start(); setRecording(1)
      tick.current = setInterval(() => { const s = Math.round((Date.now() - began) / 1000); setRecording(s || 1); if (s >= MAX_SECONDS) r.stop() }, 500)
    } catch (e) { setNote({ ok: false, text: e instanceof DOMException && e.name === 'NotAllowedError' ? 'لم يُسمح باستعمال الميكروفون. اسمح به من إعدادات المتصفح أو الجهاز.' : 'تعذّر بدء التسجيل: ' + (e instanceof Error ? e.message : String(e)) }) }
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() && !clip) { setNote({ ok: false, text: 'اكتب اقتراحك أو سجّله بصوتك أولاً.' }); return }
    const s: Suggestion = { id: uid() + uid(), kind, text: text.trim(), where: where.trim() || undefined, createdAt: new Date().toISOString(), status: 'pending', attempts: 0 }
    if (clip) { s.audioId = uid(); s.audioMime = clip.blob.type; s.seconds = clip.seconds; await putFile(s.audioId, clip.blob) }
    let next = [s, ...loadOutbox()]; store(next); setText(''); setWhere(''); setClip(null)
    if (inbox && navigator.onLine) { setSending(true); next = await deliver(inbox, from); setList(next); setSending(false) }
    const mine = next.find(x => x.id === s.id) ?? s
    setNote(mine.status === 'sent' ? { ok: true, text: `وصل اقتراحك إلى المطوّر${devName() ? ` (${devName()})` : ''}. شكراً لك.` }
      : inbox ? { ok: true, text: 'حُفظ اقتراحك، وسيُرسل تلقائياً عند توفر الإنترنت.' } : { ok: true, text: 'حُفظ اقتراحك. اضغط «أرسله الآن» بجانبه لإرساله إلى المطوّر.' })
  }
  const sendNow = async (s: Suggestion) => {
    const audio = s.audioId ? await getFile(s.audioId) : undefined
    const done = await shareOut({ title: `أراضي — ${SUGGESTION[s.kind]}`, text: describe(s, from), file: audio ? new File([audio], `voice-${s.id}.${audioExt(s.audioMime || audio.type)}`, { type: s.audioMime || audio.type }) : undefined, email: devContact() })
    if (done) store(loadOutbox().map(x => (x.id === s.id ? { ...x, status: 'sent', sentAt: new Date().toISOString() } : x)))
  }
  const retry = async () => { setSending(true); setList(await deliver(inbox, from)); setSending(false) }
  const remove = async (s: Suggestion) => { if (s.audioId) await deleteFile(s.audioId).catch(() => {}); store(loadOutbox().filter(x => x.id !== s.id)) }
  const pending = list.filter(s => s.status === 'pending').length

  return <>
    <div className="pagehead"><h1>📮 اقتراحاتك للمطوّر</h1>{pending > 0 && <span className="pill soon">{pending} بانتظار الإرسال</span>}</div>
    <Section title="اقتراح جديد" note={`اكتب أو سجّل بصوتك ما تقترحه أو ما تريد تعديله في التطبيق${devName() ? `، ويصل إلى ${devName()}` : ''}.`}>
      <form onSubmit={submit} className="gateform">
        <div className="chips" role="group" aria-label="النوع">{(Object.keys(SUGGESTION) as SuggestionKind[]).map(k => <button type="button" key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'idea' ? '💡' : k === 'problem' ? '🐞' : '✏️'} {SUGGESTION[k]}</button>)}</div>
        <Field label={kind === 'edit' ? 'ما الذي تريد تعديله؟' : 'يخص أي جزء من التطبيق؟ (اختياري)'}><input value={where} placeholder="مثال: صفحة التقارير، جدول الحصص…" onChange={e => setWhere(e.target.value)} /></Field>
        <Field label="اكتب هنا"><textarea rows={5} className="doctext" value={text} onChange={e => setText(e.target.value)} /></Field>
        <div className="inline wrap">
          {canRecord ? recording ? <button type="button" className="btn danger" onClick={() => rec.current?.stop()}>⏹ أوقف التسجيل ({recording} ث)</button>
            : <button type="button" className="btn" onClick={start}>🎤 {clip ? 'أعد التسجيل' : 'سجّل بصوتك'}</button>
            : <span className="muted">التسجيل الصوتي غير مدعوم في هذا المتصفح.</span>}
          {clip && !recording && <><audio controls src={clip.url} aria-label="التسجيل" /><button type="button" className="btn small danger" onClick={() => setClip(null)}>حذف التسجيل</button></>}
        </div>
        {note && <p className={note.ok ? 'note' : 'refuse'} role="status">{note.text}</p>}
        <button className="btn primary" disabled={!!recording || sending}>{sending ? 'جارٍ الإرسال…' : 'إرسال'}</button>
      </form>
    </Section>

    <Section title="ما أرسلته" actions={inbox && pending > 0 ? <button className="btn small" disabled={sending} onClick={retry}>أعد المحاولة الآن</button> : undefined}
      note={inbox ? 'ما لم يُرسل بعد يُرسل تلقائياً عند توفر الإنترنت.' : 'هذه النسخة بلا صندوق استقبال تلقائي: أرسل كل اقتراح بزر «أرسله الآن» عبر البريد أو واتساب.'}>
      {!list.length && <p className="muted">لم ترسل شيئاً بعد.</p>}
      <ul className="rows">{list.map(s => <li key={s.id}><div className="srow">
        <span className="ricon" aria-hidden>{s.audioId ? '🎤' : '📝'}</span>
        <span className="rmain"><b>{SUGGESTION[s.kind]}{s.where ? ` — ${s.where}` : ''}</b><small>{s.text || `تسجيل صوتي ${s.seconds ?? ''} ث`}</small><small>{s.createdAt.slice(0, 10)}{s.status === 'pending' && s.lastError ? ` — ${s.lastError}` : ''}</small></span>
        <span className={'pill ' + (s.status === 'sent' ? 'replied' : 'soon')}>{s.status === 'sent' ? '✓ أُرسل' : 'بانتظار الإرسال'}</span>
        {s.status === 'pending' && <button className="btn small primary" onClick={() => sendNow(s)}>أرسله الآن</button>}
        <button className="btn small danger" aria-label="حذف" onClick={() => remove(s)}>✕</button>
      </div></li>)}</ul>
    </Section>

    {auth.isDeveloper && <Section title="للمطوّر: صندوق الاستقبال">
      {inbox ? <p className="note">صندوق الاستقبال مُعدّ. اقتراحات المستخدمين تصل إلى بريدك تلقائياً.</p>
        : <p className="todo">لم يُعدّ صندوق استقبال بعد، فاقتراحات المستخدمين لا تصلك تلقائياً؛ يرسلونها يدوياً بالبريد أو واتساب. الإعداد مرة واحدة على حسابك في Google، وخطواته عند مُعدّ التطبيق.</p>}
    </Section>}
  </>
}
