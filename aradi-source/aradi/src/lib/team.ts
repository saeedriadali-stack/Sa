import { checkPass, makePass, type PassHash } from './license'
import { uid } from './store'
import type { Db } from './types'

/** The parts of the office's work a manager can open or close for each employee. */
export type Area = 'archive' | 'basins' | 'reports' | 'seizures' | 'land'
export type Level = 'none' | 'view' | 'edit'
export const AREAS: [Area, string][] = [
  ['archive', '🗂️ الأرشيف والمواعيد'], ['basins', '📋 الأحواض'], ['reports', '📊 التقارير الشهرية'],
  ['seizures', '⛔ الحجوزات'], ['land', '🗺️ القطع والإرث والأشخاص'],
]
export const AREA_LABEL = Object.fromEntries(AREAS) as Record<Area, string>
export const LEVEL: Record<Level, string> = { none: 'لا يراه', view: 'اطلاع فقط', edit: 'اطلاع وتعديل' }
export type Perms = Record<Area, Level>
export const allPerms = (level: Level): Perms => Object.fromEntries(AREAS.map(([a]) => [a, level])) as Perms

export interface Member { id: string; name: string; pass: PassHash; perms: Perms; active: boolean; lastIn?: string }
/** One line of the manager's record: who came in, or who changed which part. */
export interface LogEntry { at: string; who: string; what: 'in' | Area }
export interface Team { members: Member[]; log: LogEntry[] }

export const TEAM_KEY = 'aradi-team-v1'
export const MIN_SUB_PASS = 4
const LOG_MAX = 300
const fold = (s: string) => s.trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')

export function parseTeam(text: string | null | undefined): Team {
  try {
    const t = JSON.parse(text ?? 'null')
    if (!t || !Array.isArray(t.members)) return { members: [], log: [] }
    const members = (t.members as Member[]).filter(m => m && typeof m.id === 'string' && typeof m.name === 'string' && m.pass && typeof m.pass.hash === 'string')
      .map(m => ({ ...m, active: m.active !== false, perms: { ...allPerms('none'), ...m.perms } }))
    return { members, log: Array.isArray(t.log) ? t.log.filter((e: LogEntry) => e && typeof e.at === 'string' && typeof e.who === 'string') : [] }
  } catch { return { members: [], log: [] } }
}
export const loadTeam = (): Team => { try { return parseTeam(globalThis.localStorage?.getItem(TEAM_KEY)) } catch { return { members: [], log: [] } } }
export const saveTeam = (t: Team) => { try { globalThis.localStorage?.setItem(TEAM_KEY, JSON.stringify(t)) } catch { /* storage blocked */ } }

/** Why this name or sub-password cannot be used, or '' when it can. */
export function memberProblem(team: Team, name: string, password: string | null, selfId?: string): string {
  if (!name.trim()) return 'اكتب اسم الموظف.'
  if (team.members.some(m => m.id !== selfId && fold(m.name) === fold(name))) return 'يوجد موظف بهذا الاسم. ميّز الاسم (اسم الأب مثلاً).'
  if (password !== null && password.length < MIN_SUB_PASS) return `كلمة السر الفرعية قصيرة: ${MIN_SUB_PASS} خانات على الأقل.`
  return ''
}
export async function addMember(team: Team, name: string, password: string, perms: Perms): Promise<Team> {
  const why = memberProblem(team, name, password); if (why) throw new Error(why)
  return { ...team, members: [...team.members, { id: uid(), name: name.trim().replace(/\s+/g, ' '), pass: await makePass(password), perms: { ...perms }, active: true }] }
}
export const patchMember = (team: Team, id: string, patch: Partial<Omit<Member, 'id' | 'pass'>>): Team => ({ ...team, members: team.members.map(m => m.id === id ? { ...m, ...patch } : m) })
export async function setMemberPass(team: Team, id: string, password: string): Promise<Team> {
  if (password.length < MIN_SUB_PASS) throw new Error(`كلمة السر الفرعية قصيرة: ${MIN_SUB_PASS} خانات على الأقل.`)
  const pass = await makePass(password)
  return { ...team, members: team.members.map(m => m.id === id ? { ...m, pass } : m) }
}
export const removeMember = (team: Team, id: string): Team => ({ ...team, members: team.members.filter(m => m.id !== id) })
/** A stopped employee keeps their line and permissions but cannot come in. */
export const canEnter = (m: Member | undefined): m is Member => !!m && m.active
export const checkMember = async (m: Member | undefined, password: string) => canEnter(m) && checkPass(password, m.pass)

/** Repeated changes by the same person to the same part within ten minutes are one line. */
export function logged(team: Team, who: string, what: LogEntry['what'], at: string): Team {
  const last = [...team.log].reverse().find(e => e.who === who && e.what === what)
  if (what !== 'in' && last && Date.parse(at) - Date.parse(last.at) < 10 * 60_000) return team
  return { ...team, log: [...team.log, { at, who, what }].slice(-LOG_MAX) }
}

const SETTINGS_OF_REPORTS = new Set(['offices', 'indicators', 'reportTemplate', 'reportTemplateMap'])
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
/** Which parts differ between two states; 'settings' stands for the manager's own settings. */
export function changedAreas(prev: Db, next: Db): (Area | 'settings')[] {
  const out = new Set<Area | 'settings'>()
  if (!same(prev.docs, next.docs)) out.add('archive')
  if (!same(prev.postings, next.postings)) out.add('basins')
  if (!same(prev.reports, next.reports) || !same(prev.monthNotes, next.monthNotes)) out.add('reports')
  if (!same(prev.seizures, next.seizures)) out.add('seizures')
  if (!same(prev.persons, next.persons) || !same(prev.estates, next.estates) || !same(prev.parcels, next.parcels)) out.add('land')
  const a = prev.settings as unknown as Record<string, unknown>, b = next.settings as unknown as Record<string, unknown>
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!same(a[k], b[k])) out.add(SETTINGS_OF_REPORTS.has(k) ? 'reports' : 'settings')
  return [...out]
}
/** The parts of a change this employee may not make; empty when the whole change is allowed. */
export const refused = (perms: Perms, areas: (Area | 'settings')[]) => areas.filter(a => a === 'settings' || perms[a] !== 'edit')

/** What an employee's screens are given: parts closed to them are simply empty, so no page, search or summary can show them. */
export function visibleDb(db: Db, perms: Perms): Db {
  const hide = (a: Area) => perms[a] === 'none'
  if (!AREAS.some(([a]) => hide(a))) return db
  return {
    ...db,
    docs: hide('archive') ? [] : db.docs,
    postings: hide('basins') ? [] : db.postings,
    reports: hide('reports') ? [] : db.reports, monthNotes: hide('reports') ? {} : db.monthNotes,
    seizures: hide('seizures') ? [] : db.seizures,
    persons: hide('land') ? [] : db.persons, estates: hide('land') ? [] : db.estates, parcels: hide('land') ? [] : db.parcels,
  }
}

/** The part a page belongs to; 'manager' for pages only the account's manager opens; null for pages open to everyone. */
export function pageArea(page: string): Area | 'manager' | null {
  switch (page) {
    case 'archive': case 'doc': case 'agenda': case 'reply': case 'register': return 'archive'
    case 'basins': return 'basins'
    case 'reports': return 'reports'
    case 'seizures': return 'seizures'
    case 'parcels': case 'parcel': case 'people': case 'estate': case 'report': return 'land'
    case 'settings': case 'developer': return 'manager'
    default: return null
  }
}
export const mayOpen = (perms: Perms | null, page: string) => { const a = pageArea(page); return !perms || a === null || (a !== 'manager' && perms[a] !== 'none') }
