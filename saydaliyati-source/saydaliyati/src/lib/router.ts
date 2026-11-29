import { useSyncExternalStore } from 'react'

// Routes look like "/drug/acamol-500-mg" and are written as "#/drug/..." links.
// Normally the address bar hash is the source of truth, so links, the back button and bookmarks work
// from any static host. Where the hash is not ours to use (an embedded preview), the route is kept in memory.
const EMBEDDED = import.meta.env.MODE === 'single'
let current = EMBEDDED ? '/' : window.location.hash.replace(/^#/, '') || '/'
const listeners = new Set<() => void>()
const set = (to: string) => { current = to || '/'; listeners.forEach((l) => l()) }

if (EMBEDDED) {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('a[href^="#/"]')
    if (!a) return
    e.preventDefault()
    set(a.getAttribute('href')!.slice(1))
  })
} else {
  window.addEventListener('hashchange', () => set(window.location.hash.replace(/^#/, '')))
}

export function useRoute() {
  const route = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => current)
  const [path, qs = ''] = route.split('?')
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(qs) }
}

export const go = (to: string, replace = false) => {
  if (EMBEDDED) return set(to)
  if (replace) { window.history.replaceState(null, '', '#' + to); set(to) }
  else window.location.hash = to
}
