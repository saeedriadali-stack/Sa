import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { loadDb, saveDb } from './lib/store'
import type { Db } from './lib/types'

interface Store { db: Db; update(fn: (draft: Db) => void): void; replace(db: Db): void }
const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db>(loadDb)
  useEffect(() => saveDb(db), [db])
  const update = (fn: (draft: Db) => void) => setDb(prev => { const next = structuredClone(prev); fn(next); return next })
  return <Ctx.Provider value={{ db, update, replace: setDb }}>{children}</Ctx.Provider>
}

export function useRoute(): string[] {
  const read = () => decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean)
  const [route, setRoute] = useState(read)
  useEffect(() => { const on = () => { setRoute(read()); window.scrollTo(0, 0) }; addEventListener('hashchange', on); return () => removeEventListener('hashchange', on) }, [])
  return route
}
export const go = (path: string) => { location.hash = '#/' + path }
