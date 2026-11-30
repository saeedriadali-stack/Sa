import { useEffect, useState } from 'react'
import { registryRepo } from './auth'
import { apkUrl, exeUrl, newerBuild, versionUrl, type Published } from './lib/update'
import { isDesktopApp, isNative } from './native'

/** Tells an installed copy that a newer build is out and where to get it. The web copy updates itself and shows nothing. */
export default function UpdateNotice() {
  const repo = registryRepo(); const installed = isNative() || isDesktopApp() || location.protocol === 'file:'
  const [found, setFound] = useState<Published>(); const [later, setLater] = useState(false)
  useEffect(() => {
    if (!installed || !repo) return
    const check = () => { if (navigator.onLine) void newerBuild(versionUrl(repo)).then(v => { if (v) setFound(v) }) }
    check(); addEventListener('online', check); const timer = setInterval(check, 6 * 3600_000)
    return () => { removeEventListener('online', check); clearInterval(timer) }
  }, [installed, repo])
  if (!found || later) return null
  const [href, label] = isNative() ? [apkUrl(repo), 'نزّل تحديث أندرويد'] : isDesktopApp() ? [exeUrl(repo), 'نزّل تحديث ويندوز'] : [versionUrl(repo).replace('version.json', ''), 'افتح النسخة المحدَّثة']
  return <div className="updatebar" role="status">
    <span>🔔 صدر تحديث جديد للتطبيق{found.at ? ` (${found.at.slice(0, 10)})` : ''}. بياناتك تبقى كما هي بعد التحديث.</span>
    <span className="inline"><a className="btn small primary" href={href} target="_blank" rel="noreferrer">{label}</a><button className="btn small" onClick={() => setLater(true)}>لاحقاً</button></span>
  </div>
}
