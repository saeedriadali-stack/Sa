import { useEffect, useState } from 'react'
import { devName, devWhatsapp, inboxUrl, registryRepo, useAuth } from './auth'
import { deliver, loadOutbox, saveOutbox } from './lib/outbox'
import { uid } from './lib/store'
import { AUTO_AFTER_HOURS, apkUrl, exeUrl, fetchApprovals, newerBuild, settled, stampUrl, updateGate, versionUrl, type Approvals, type Published, type UpdateRequest } from './lib/update'
import { isDesktopApp, isNative } from './native'

const KEY = 'aradi-update-request'
const loadRequest = (): UpdateRequest | undefined => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v && typeof v.build === 'string' && typeof v.at === 'string' ? v : undefined } catch { return undefined } }

/**
 * Tells an installed copy that a newer build is out. The user asks the developer for it; the download opens once the developer
 * clears this device, or by itself two days after the request. The web copy updates itself and shows nothing.
 */
export default function UpdateNotice() {
  const auth = useAuth(); const repo = registryRepo(); const installed = isNative() || isDesktopApp() || location.protocol === 'file:'
  const [found, setFound] = useState<Published>(); const [approvals, setApprovals] = useState<Approvals>(); const [request, setRequest] = useState(loadRequest)
  const [later, setLater] = useState(false); const [, tick] = useState(0)
  useEffect(() => {
    if (!installed || !repo) return
    const check = () => { if (navigator.onLine) void newerBuild(stampUrl(repo, isNative() ? 'android' : isDesktopApp() ? 'windows' : 'file')).then(async v => { if (v) { setApprovals(await fetchApprovals(repo)); setFound(v) } }) }
    check(); addEventListener('online', check); const timer = setInterval(() => { check(); tick(n => n + 1) }, 3600_000)
    return () => { removeEventListener('online', check); clearInterval(timer) }
  }, [installed, repo])
  if (!found || later) return null
  // A build still fresh may be followed by another the same day; it is announced once it settles, unless the developer has released it.
  const released = approvals?.build === found.build && (approvals.all || approvals.devices.includes(auth.device))
  if (!settled(found.at) && !released && !auth.isDeveloper) return null
  const gate = auth.isDeveloper ? { allowed: true as const } : updateGate(found.build, auth.device, approvals, request)
  const [href, label] = isNative() ? [apkUrl(repo), 'نزّل تحديث أندرويد'] : isDesktopApp() ? [exeUrl(repo), 'نزّل تحديث ويندوز'] : [versionUrl(repo).replace('version.json', ''), 'افتح النسخة المحدَّثة']
  const message = `طلب تحديث تطبيق أراضي\nالاسم: ${auth.grant.name}\nمعرّف الجهاز: ${auth.device}\nالتحديث: ${found.build}`
  const ask = () => {
    const r = { build: found.build, at: new Date().toISOString() }
    try { localStorage.setItem(KEY, JSON.stringify(r)) } catch { /* storage blocked: the request still goes out */ }
    setRequest(r)
    // The request reaches the developer through the same inbox as suggestions, as soon as there is a connection.
    saveOutbox([{ id: uid() + uid(), kind: 'update', text: message, createdAt: r.at, status: 'pending', attempts: 0 }, ...loadOutbox()])
    if (inboxUrl() && navigator.onLine) void deliver(inboxUrl(), { name: auth.grant.name, device: auth.device, office: auth.profile.office, phone: auth.profile.phone })
  }
  const wa = devWhatsapp() ? `https://wa.me/${devWhatsapp()}?text=${encodeURIComponent(message)}` : ''
  const dev = devName() ? ` (${devName()})` : ''
  return <div className="updatebar" role="status">
    {gate.allowed ? <>
      <span>🔔 تحديث التطبيق جاهز{'why' in gate && gate.why === 'approved' ? ` — وافق عليه المطوّر${dev}` : ''}. بياناتك تبقى كما هي بعد التحديث.</span>
      <span className="inline"><a className="btn small primary" href={href} target="_blank" rel="noreferrer">{label}</a><button className="btn small" onClick={() => setLater(true)}>لاحقاً</button></span>
    </> : request?.build === found.build ? <>
      <span>⏳ طلبت التحديث. يتاح فور موافقة المطوّر{dev}، أو تلقائياً خلال {gate.hoursLeft} ساعة.</span>
      <span className="inline">{wa && <a className="btn small" href={wa} target="_blank" rel="noreferrer">🟢 ذكّره بالواتساب</a>}<button className="btn small" onClick={() => setLater(true)}>إخفاء</button></span>
    </> : <>
      <span>🔔 صدر تحديث جديد للتطبيق. اطلبه من المطوّر{dev}؛ إن لم يُجب خلال {AUTO_AFTER_HOURS} ساعة يتاح لك تلقائياً.</span>
      <span className="inline"><button className="btn small primary" onClick={ask}>اطلب التحديث</button><button className="btn small" onClick={() => setLater(true)}>لاحقاً</button></span>
    </>}
  </div>
}
