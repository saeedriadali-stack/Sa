// The AI key and its on/off switch. Kept apart from ai.ts so pages can ask "is AI on?" without loading the SDK.
const KEY = 'aradi-ai-key', ON = 'aradi-ai-on', LEVEL = 'aradi-ai-level', SINGLE = 'aradi-ai-single'
const get = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const put = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* storage blocked */ } }
/** The key stays in this browser only: it is not part of the database or of any backup. */
export const aiKey = () => get(KEY)
export const setAiKey = (key: string) => put(KEY, key.trim())
export const aiOn = () => get(ON) === '1' && !!aiKey()
export const setAiOn = (on: boolean) => put(ON, on ? '1' : '')
/** 'max' reads with the most capable model, at a higher price per file. */
export type AiLevel = 'standard' | 'max'
export const aiLevel = (): AiLevel => (get(LEVEL) === 'max' ? 'max' : 'standard')
export const setAiLevel = (l: AiLevel) => put(LEVEL, l === 'max' ? 'max' : '')
/** Court papers are read twice (read, then review against the scan) unless the user turns that off. */
export const aiDouble = () => get(SINGLE) !== '1'
export const setAiDouble = (on: boolean) => put(SINGLE, on ? '' : '1')
