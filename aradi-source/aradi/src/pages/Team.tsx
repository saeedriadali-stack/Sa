import { useState } from 'react'
import { useAuth } from '../auth'
import { AREAS, AREA_LABEL, LEVEL, MIN_SUB_PASS, addMember, allPerms, loadTeam, memberProblem, patchMember, removeMember, saveTeam, setMemberPass, type Level, type Perms, type Team as TeamData } from '../lib/team'
import { Section } from '../ui'

const LEVELS: Level[] = ['none', 'view', 'edit']
const when = (iso?: string) => iso ? new Date(iso).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

function PermsEditor({ perms, onChange, id }: { perms: Perms; onChange(p: Perms): void; id: string }) {
  return <div className="perms">
    <div className="inline wrap"><button type="button" className="btn small" onClick={() => onChange(allPerms('edit'))}>تعديل في الكل</button><button type="button" className="btn small" onClick={() => onChange(allPerms('view'))}>اطلاع فقط في الكل</button><button type="button" className="btn small" onClick={() => onChange(allPerms('none'))}>إغلاق الكل</button></div>
    {AREAS.map(([a, label]) => <label key={a} className="permrow"><span>{label}</span>
      <select aria-label={`${label} — ${id}`} value={perms[a]} onChange={e => onChange({ ...perms, [a]: e.target.value as Level })}>{LEVELS.map(l => <option key={l} value={l}>{LEVEL[l]}</option>)}</select>
    </label>)}
  </div>
}

/** The office account: the manager adds employees, each with a name, a sub-password and what they may see or change. */
export default function Team() {
  const auth = useAuth()
  const [team, setTeam] = useState<TeamData>(loadTeam)
  const [form, setForm] = useState({ name: '', pass: '', perms: allPerms('view') })
  const [error, setError] = useState(''); const [note, setNote] = useState(''); const [open, setOpen] = useState(''); const [showLog, setShowLog] = useState(false)
  const put = (t: TeamData) => { saveTeam(t); setTeam(t) }
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setNote('')
    try { put(await addMember(loadTeam(), form.name, form.pass, form.perms)); setNote(`أُضيف «${form.name.trim()}». أعطه اسمه وكلمة السر الفرعية؛ يختار اسمه في شاشة الدخول ويكتبها.`); setForm({ name: '', pass: '', perms: allPerms('view') }) }
    catch (err) { setError((err as Error).message) }
  }
  const newPass = async (id: string, name: string) => {
    const pw = prompt(`كلمة السر الفرعية الجديدة لـ«${name}» (${MIN_SUB_PASS} خانات على الأقل):`); if (pw === null) return
    try { put(await setMemberPass(loadTeam(), id, pw)); setNote(`غُيّرت كلمة السر الفرعية لـ«${name}».`); setError('') } catch (err) { setError((err as Error).message) }
  }
  const rename = (id: string, name: string) => {
    const next = prompt('اسم الموظف:', name); if (next === null) return
    const why = memberProblem(team, next, null, id); if (why) { setError(why); return }
    put(patchMember(loadTeam(), id, { name: next.trim().replace(/\s+/g, ' ') })); setError('')
  }
  return <Section title="👥 حساب المكتب: الموظفون وصلاحياتهم" note={`أنت مدير هذا الحساب (${auth.grant.name}). أضف موظفي المكتب، ولكل موظف اسمه وكلمة سر فرعية تختارها أنت وتعطيه إياها، وحدّد ما يراه وما يعدّله. الإعدادات والنسخ الاحتياطي وإدارة الموظفين تبقى لك وحدك.`}>
    {!team.members.length && <p className="muted">لا موظفين بعد. ما دام الحساب بلا موظفين يبقى الدخول بكلمة سرك كما هو.</p>}
    <ul className="rows team">{team.members.map(m => <li key={m.id} className={m.active ? '' : 'off'}>
      <div className="inline wrap teamhead">
        <b>👤 {m.name}</b>{!m.active && <span className="pill m-red">موقوف</span>}
        <small className="muted">آخر دخول: {when(m.lastIn)}</small>
        <span className="grow" />
        <button className="btn small" onClick={() => setOpen(open === m.id ? '' : m.id)} aria-expanded={open === m.id}>{open === m.id ? 'إغلاق' : 'الصلاحيات'}</button>
        <button className="btn small" onClick={() => newPass(m.id, m.name)}>كلمة سر جديدة</button>
        <button className="btn small" onClick={() => rename(m.id, m.name)}>تعديل الاسم</button>
        <button className="btn small" onClick={() => put(patchMember(loadTeam(), m.id, { active: !m.active }))}>{m.active ? 'إيقاف' : 'تفعيل'}</button>
        <button className="btn small danger" onClick={() => { if (confirm(`حذف الموظف «${m.name}» من الحساب؟ ما أدخله من بيانات يبقى.`)) put(removeMember(loadTeam(), m.id)) }}>حذف</button>
      </div>
      <p className="muted permsum">{AREAS.map(([a]) => `${AREA_LABEL[a].replace(/^\S+\s/, '')}: ${LEVEL[m.perms[a]]}`).join(' · ')}</p>
      {open === m.id && <PermsEditor id={m.name} perms={m.perms} onChange={perms => put(patchMember(loadTeam(), m.id, { perms }))} />}
    </li>)}</ul>
    <form onSubmit={add} className="teamadd">
      <h3>إضافة موظف</h3>
      <div className="form"><label className="field"><span>اسم الموظف</span><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></label>
      <label className="field"><span>كلمة السر الفرعية</span><input dir="ltr" autoComplete="off" value={form.pass} onChange={e => setForm({ ...form, pass: e.target.value })} required minLength={MIN_SUB_PASS} placeholder={`${MIN_SUB_PASS} خانات على الأقل`} /></label></div>
      <PermsEditor id="موظف جديد" perms={form.perms} onChange={perms => setForm({ ...form, perms })} />
      <div><button className="btn primary">أضف الموظف</button></div>
    </form>
    {error && <p className="refuse" role="alert">{error}</p>}
    {note && <p className="note" role="status">{note}</p>}
    {!!team.log.length && <>
      <button className="btn small" onClick={() => { setTeam(loadTeam()); setShowLog(!showLog) }} aria-expanded={showLog}>{showLog ? 'إخفاء السجل' : `📜 سجل الدخول والتعديل (${team.log.length})`}</button>
      {showLog && <div className="scroll"><table className="shares"><thead><tr><th>الوقت</th><th>الموظف</th><th>ماذا</th></tr></thead><tbody>
        {[...team.log].reverse().map((e, i) => <tr key={i}><td>{when(e.at)}</td><td>{e.who}</td><td>{e.what === 'in' ? 'دخل إلى التطبيق' : `عدّل في ${AREA_LABEL[e.what]}`}</td></tr>)}
      </tbody></table></div>}
    </>}
    <p className="muted">كلمات السر الفرعية لا تُحفظ بنصّها، فلا تُعرض بعد إضافتها: إن نسي موظف كلمته فاضغط «كلمة سر جديدة». الموظفون يعملون على هذا الجهاز نفسه وعلى بياناته؛ جهاز آخر يحتاج تفعيلاً مستقلاً وبياناته مستقلة.</p>
  </Section>
}
