import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'

// Keeps installed copies current. The app checks for a new version when it opens, whenever it comes back
// to the foreground, and every ten minutes while open. A new version is never applied silently, because a
// reload in the middle of a sale would empty the cart: the person sees a bar and chooses when to update.
let ready = false
const listeners = new Set<() => void>()

const update = registerSW({
  onNeedRefresh() { ready = true; listeners.forEach((l) => l()) },
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => { if (navigator.onLine) registration.update().catch(() => {}) }
    setInterval(check, 10 * 60 * 1000)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  },
})

export const applyUpdate = () => update(true)
export function useUpdateReady(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => ready)
}
