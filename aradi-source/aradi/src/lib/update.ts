// Installed copies (Android, Windows, the single file) cannot update themselves; they ask the published site what the current build is.
declare const __BUILD__: string
export const BUILD: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'

export interface Published { build: string; at?: string }
/** The address of the published build's stamp, from the "owner/repo" the app was built for. */
export const versionUrl = (repo: string) => { const [owner, name] = repo.split('/'); return owner && name ? `https://${owner.toLowerCase()}.github.io/${name}/aradi/version.json` : '' }
export const apkUrl = (repo: string) => `https://github.com/${repo}/releases/download/aradi-apk/aradi.apk`
export const exeUrl = (repo: string) => `https://github.com/${repo}/releases/download/aradi-windows/aradi-setup.exe`

/** The published build when it differs from this one; undefined when up to date, offline, or the answer is not understood. */
export async function newerBuild(url: string, mine = BUILD, get: typeof fetch = fetch): Promise<Published | undefined> {
  if (!url || mine === 'dev') return undefined
  try {
    const res = await get(`${url}?t=${Date.now()}`, { cache: 'no-store' }); if (!res.ok) return undefined
    const v = await res.json() as Partial<Published>
    return typeof v?.build === 'string' && /^[0-9a-f]{8,40}$/.test(v.build) && v.build !== mine ? { build: v.build, at: typeof v.at === 'string' ? v.at : undefined } : undefined
  } catch { return undefined }
}
