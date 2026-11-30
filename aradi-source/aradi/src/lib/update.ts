// Installed copies (Android, Windows, the single file) cannot update themselves; they ask the published site what the current build is.
declare const __BUILD__: string
export const BUILD: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'

export interface Published { build: string; at?: string }
/** The address of the published build's stamp, from the "owner/repo" the app was built for. */
export const versionUrl = (repo: string) => { const [owner, name] = repo.split('/'); return owner && name ? `https://${owner.toLowerCase()}.github.io/${name}/aradi/version.json` : '' }
/**
 * Where an installed copy learns which build its own download currently is. Android and Windows each have their own record,
 * written by their build job only after the new file is published, so a build that failed is never announced.
 */
export const stampUrl = (repo: string, platform: 'android' | 'windows' | 'file') =>
  !repo.includes('/') ? '' : platform === 'file' ? versionUrl(repo) : `https://raw.githubusercontent.com/${repo}/main/aradi-users/build-${platform}.json`
/** A build is announced once it has been out this long, so several changes in a day arrive as one update. */
export const SETTLE_HOURS = 24
export const settled = (at: string | undefined, now = Date.now()) => !at || !(now - Date.parse(at) < SETTLE_HOURS * 3600_000)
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

// ---- The developer's say over who installs an update ----
/** Which devices the developer has cleared for a given build; kept beside the stop list in the developer's repository. */
export interface Approvals { build: string; all: boolean; devices: string[] }
export const UPDATES_PATH = 'aradi-users/updates.json'
/** An update nobody answered for becomes available by itself after this long. */
export const AUTO_AFTER_HOURS = 48
export const approvalsUrl = (repo: string) => (repo.includes('/') ? `https://raw.githubusercontent.com/${repo}/main/${UPDATES_PATH}` : '')

export function parseApprovals(text: string): Approvals | undefined {
  try { const v = JSON.parse(text) as Partial<Approvals>; return typeof v?.build === 'string' ? { build: v.build, all: v.all === true, devices: Array.isArray(v.devices) ? v.devices.filter(d => typeof d === 'string') : [] } : undefined } catch { return undefined }
}
export async function fetchApprovals(repo: string, get: typeof fetch = fetch): Promise<Approvals | undefined> {
  const url = approvalsUrl(repo); if (!url) return undefined
  try { const res = await get(`${url}?t=${Date.now()}`, { cache: 'no-store' }); return res.ok ? parseApprovals(await res.text()) : undefined } catch { return undefined }
}

export interface UpdateRequest { build: string; at: string }
/**
 * May this device install the build now? Yes once the developer cleared it (this device or everyone, for this very build),
 * or once the user's request has waited out the allowance unanswered. Approvals for an older build do not carry over.
 */
export function updateGate(build: string, device: string, approvals: Approvals | undefined, request: UpdateRequest | undefined, now = Date.now()): { allowed: boolean; why?: 'approved' | 'waited'; hoursLeft?: number } {
  if (approvals?.build === build && (approvals.all || approvals.devices.includes(device))) return { allowed: true, why: 'approved' }
  if (request?.build !== build) return { allowed: false }
  const waited = (now - Date.parse(request.at)) / 3600_000
  return waited >= AUTO_AFTER_HOURS ? { allowed: true, why: 'waited' } : { allowed: false, hoursLeft: Math.max(1, Math.ceil(AUTO_AFTER_HOURS - waited)) }
}
/** The approvals file after clearing one device, or everyone, for a build. Starting a new build drops the old list. */
export function approveFor(current: Approvals | undefined, build: string, who: string | 'all'): Approvals {
  const base = current?.build === build ? current : { build, all: false, devices: [] }
  return who === 'all' ? { ...base, all: true } : { ...base, devices: [...new Set([...base.devices, who])] }
}
