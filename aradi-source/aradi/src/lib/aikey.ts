// The AI key and its on/off switch. Kept apart from ai.ts so pages can ask "is AI on?" without loading the SDK.
const KEY = 'aradi-ai-key', ON = 'aradi-ai-on'
const get = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const put = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* storage blocked */ } }
/** The key stays in this browser only: it is not part of the database or of any backup. */
export const aiKey = () => get(KEY)
export const setAiKey = (key: string) => put(KEY, key.trim())
export const aiOn = () => get(ON) === '1' && !!aiKey()
export const setAiOn = (on: boolean) => put(ON, on ? '1' : '')
