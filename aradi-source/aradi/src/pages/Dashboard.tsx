import { useMemo } from 'react'
import { KIND_ICON, SOURCE, SOURCE_ORDER, daysBetween, docTitle, dueText, sourceLabel, statusOf, today, upcomingHearings } from '../lib/archive'
import { useStore } from '../state'
import Upload from './Upload'

import { dayName } from './Agenda'

export default function Dashboard() {
  const { db } = useStore()
  const now = today()
  const s = useMemo(() => {
    const by = (st: string) => db.docs.filter(d => statusOf(d, now) === st)
    const overdue = by('overdue'), soon = by('soon'), pending = by('pending'), replied = by('replied')
    const hearings = upcomingHearings(db, now)
    const urgent = [...overdue, ...soon].sort((a, b) => (a.replyDue ?? '').localeCompare(b.replyDue ?? ''))
    return { overdue, soon, pending, replied, hearings, urgent, week: hearings.filter(d => daysBetween(now, d.nextHearing!) <= 7) }
  }, [db, now])
  const waiting = s.overdue.length + s.soon.length + s.pending.length
  const done = db.docs.filter(d => d.needsReply).length ? Math.round((s.replied.length / db.docs.filter(d => d.needsReply).length) * 100) : 0
  const tiles: [string, number, string, string, string][] = [
    ['متأخرة عن الرد', s.overdue.length, '🚨', 'bad', '#/archive/overdue'],
    ['تستحق خلال 3 أيام', s.soon.length, '⏳', 'warn', '#/archive/soon'],
    ['بانتظار الرد', waiting, '📨', 'plain', '#/archive/waiting'],
    ['جلسات هذا الأسبوع', s.week.length, '📅', 'olive', '#/agenda'],
    ['تم الرد عليها', s.replied.length, '✅', 'ok', '#/archive/replied'],
    ['قطع الأراضي', db.parcels.length, '🗺️', 'plain', '#/parcels'],
    ['حجوزات قائمة', db.seizures.filter(x => !x.lifted).length, '⛔', db.seizures.some(x => !x.lifted) ? 'warn' : 'plain', '#/seizures'],
  ]
  return <>
    <div className="hero">
      <div><h1>{db.settings.office.name || 'لوحة العمل'}</h1><p>{dayName(now)} {now} — {waiting ? `بانتظار ردّك: ${waiting}${s.overdue.length ? ` — منها متأخر: ${s.overdue.length}` : ''}` : 'لا كتب بانتظار الرد.'}</p></div>
      {db.docs.some(d => d.needsReply) && <div className="ring" style={{ ['--p' as string]: done }} role="img" aria-label={`نسبة الإنجاز ${done}%`}><b>{done}%</b><small>أُنجز</small></div>}
    </div>
    <div className="tiles">{tiles.map(([label, n, icon, tone, href]) => <a key={label} className={'tile ' + tone} href={href}>
      <span className="ticon" aria-hidden>{icon}</span><b>{n}</b><span>{label}</span>
    </a>)}</div>

    <BackupReminder />
    <Upload />

    <div className="cols">
      <section className="card">
        <header><h2>🔔 يحتاج ردّك الآن</h2><a href="#/archive/waiting">الكل</a></header>
        {!s.urgent.length && <p className="muted">لا شيء مستعجل. 👌</p>}
        <ul className="rows">{s.urgent.slice(0, 6).map(d => <li key={d.id}><a href={'#/doc/' + d.id}>
          <span className="ricon" aria-hidden>{KIND_ICON[d.kind]}</span>
          <span className="rmain"><b>{docTitle(d)}</b><small>{sourceLabel(d)}{d.subject ? ` — ${d.subject}` : ''}</small></span>
          <span className={'pill ' + statusOf(d, now)}>{dueText(d, now)}</span>
        </a></li>)}</ul>
      </section>
      <section className="card">
        <header><h2>📅 الجلسات القادمة</h2><a href="#/agenda">كل المواعيد</a></header>
        {!s.hearings.length && <p className="muted">لا جلسات قادمة مسجّلة.</p>}
        <ul className="rows">{s.hearings.slice(0, 6).map(d => { const left = daysBetween(now, d.nextHearing!); return <li key={d.id}><a href={'#/doc/' + d.id}>
          <span className="datebox"><b>{d.nextHearing!.slice(8)}</b><small>{d.nextHearing!.slice(5, 7)}/{d.nextHearing!.slice(0, 4)}</small></span>
          <span className="rmain"><b>{docTitle(d)}</b><small>{dayName(d.nextHearing!)} — {sourceLabel(d)}</small></span>
          <span className={'pill ' + (left <= 2 ? 'soon' : 'pending')}>{left === 0 ? 'اليوم' : left === 1 ? 'غداً' : `بعد ${left} يوم`}</span>
        </a></li> })}</ul>
      </section>
    </div>

    <h2 className="sub">حسب الجهة</h2>
    <div className="tiles sources">{SOURCE_ORDER.map(k => { const list = db.docs.filter(d => d.source === k); const open = list.filter(d => ['overdue', 'soon', 'pending'].includes(statusOf(d, now))).length
      return <a key={k} className="tile plain" href={'#/archive/source-' + k}><span className="ticon" aria-hidden>{k === 'other' ? '🏢' : '🏛️'}</span><b>{list.length}</b><span>{SOURCE[k]}</span><small>{open ? `${open} بانتظار الرد` : 'لا شيء معلّق'}</small></a> })}</div>
  </>
}

/** Everything lives in this browser only, so nag when there is data and no recent backup. */
function BackupReminder() {
  const { db } = useStore()
  if (!db.docs.length && !db.parcels.length) return null
  let last = ''
  try { last = localStorage.getItem('aradi-last-backup') ?? '' } catch { /* storage blocked */ }
  const age = last ? daysBetween(last, today()) : Infinity
  if (age <= 7) return null
  return <p className="todo">💾 {last ? `آخر نسخة احتياطية قبل ${age} يوماً.` : 'لم تُصدَّر نسخة احتياطية بعد.'} البيانات محفوظة في هذا المتصفح فقط. <a href="#/settings">صدّر نسخة الآن</a></p>
}
