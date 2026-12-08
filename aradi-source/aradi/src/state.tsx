import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './auth'
import { loadDb, saveDb } from './lib/store'
import { AREA_LABEL, changedAreas, loadTeam, logged, refused, saveTeam, visibleDb } from './lib/team'
import type { Db } from './lib/types'

interface Store { db: Db; update(fn: (draft: Db) => void): void; replace(db: Db): void }
const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)

/** Thrown out of a save the employee may not make, so the page does not go on to announce it as saved. */
export class Denied extends Error {}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { member } = useAuth()
  const [full, setFull] = useState<Db>(loadDb)
  const latest = useRef(full)
  const [denied, setDenied] = useState('')
  useEffect(() => saveDb(full), [full])
  useEffect(() => { if (!denied) return; const t = setTimeout(() => setDenied(''), 4500); return () => clearTimeout(t) }, [denied])
  // A refused save is already explained on screen; it is not a fault to report.
  useEffect(() => {
    const quiet = (e: ErrorEvent | PromiseRejectionEvent) => { if (('error' in e ? e.error : e.reason) instanceof Denied) e.preventDefault() }
    addEventListener('error', quiet); addEventListener('unhandledrejection', quiet)
    return () => { removeEventListener('error', quiet); removeEventListener('unhandledrejection', quiet) }
  }, [])
  const deny = (text: string): never => { setDenied(text); throw new Denied(text) }
  const set = (next: Db) => { latest.current = next; setFull(next) }
  const update = (fn: (draft: Db) => void) => {
    const next = structuredClone(latest.current); fn(next)
    if (member) {
      // An employee's change is checked against what was really saved, whatever the page that made it.
      const areas = changedAreas(latest.current, next); if (!areas.length) return
      const no = refused(member.perms, areas)
      if (no.length) deny(`لم يُحفظ التغيير: ليست لك صلاحية التعديل في ${no.map(a => a === 'settings' ? 'الإعدادات' : AREA_LABEL[a]).join('، ')}. راجع مدير الحساب.`)
      const at = new Date().toISOString(); let team = loadTeam()
      for (const a of areas) if (a !== 'settings') team = logged(team, member.name, a, at)
      saveTeam(team)
    }
    set(next)
  }
  const replace = (db: Db) => { if (member) deny('استبدال البيانات لمدير الحساب فقط.'); set(db) }
  // Parts closed to the employee are empty for every page, the search and the assistant alike.
  const db = useMemo(() => member ? visibleDb(full, member.perms) : full, [full, member])
  return <Ctx.Provider value={{ db, update, replace }}>{children}{denied && <div className="denied" role="alert">{denied}</div>}</Ctx.Provider>
}

export function useRoute(): string[] {
  const read = () => decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean)
  const [route, setRoute] = useState(read)
  useEffect(() => { const on = () => { setRoute(read()); window.scrollTo(0, 0) }; addEventListener('hashchange', on); return () => removeEventListener('hashchange', on) }, [])
  return route
}
export const go = (path: string) => { location.hash = '#/' + path }
