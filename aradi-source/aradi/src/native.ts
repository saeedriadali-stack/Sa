// Inside the Android app there is no browser download bar, no "open in new tab" and no print dialog.
// These helpers do the nearest native thing there and the ordinary browser thing everywhere else.
import { Capacitor } from '@capacitor/core'

export const isNative = () => Capacitor.isNativePlatform()
/** The Windows program (Electron): a real Chromium, but without the speech service Chrome ships with. */
export const isDesktopApp = () => /\bElectron\//.test(navigator.userAgent)

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] ?? ''); r.onerror = () => reject(r.error); r.readAsDataURL(blob)
})

/** Hand a file to Android's share sheet (save to Files, open in a viewer, send by WhatsApp or email…). */
async function shareFile(name: string, data: string | Blob) {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const path = name.replace(/[\\/:*?"<>|]/g, '-')
  const written = typeof data === 'string'
    ? await Filesystem.writeFile({ path, data, directory: Directory.Cache, encoding: Encoding.UTF8 })
    : await Filesystem.writeFile({ path, data: await toBase64(data), directory: Directory.Cache })
  await Share.share({ title: name, url: written.uri })
}

/**
 * Hand a message, and a file if there is one, to another app so the user can send it (email, WhatsApp…).
 * Returns whether something was actually handed over; a cancelled share sheet is false.
 */
export async function shareOut(o: { title: string; text: string; file?: File; email?: string }): Promise<boolean> {
  try {
    if (isNative()) {
      const { Share } = await import('@capacitor/share')
      let files: string[] | undefined
      if (o.file) { const { Filesystem, Directory } = await import('@capacitor/filesystem'); files = [(await Filesystem.writeFile({ path: o.file.name, data: await toBase64(o.file), directory: Directory.Cache })).uri] }
      await Share.share({ title: o.title, text: o.text, files }); return true
    }
    const data: ShareData = { title: o.title, text: o.text, ...(o.file ? { files: [o.file] } : {}) }
    if (navigator.share && (!o.file || navigator.canShare?.(data))) { await navigator.share(data); return true }
  } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return false }
  // No share sheet (most desktop browsers): open an email with the text, and save the recording beside it to attach by hand.
  if (o.file) { const a = document.createElement('a'); a.href = URL.createObjectURL(o.file); a.download = o.file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  location.href = `mailto:${o.email ?? ''}?subject=${encodeURIComponent(o.title)}&body=${encodeURIComponent(o.text + (o.file ? `\n\n(أرفق الملف ${o.file.name} الذي نُزّل الآن)` : ''))}`
  return true
}

/** Save text as a file: a normal download in the browser, the share sheet in the Android app. */
export function saveText(name: string, text: string, type: string) {
  if (isNative()) { shareFile(name, text).catch(e => alert('تعذّر حفظ الملف: ' + (e instanceof Error ? e.message : String(e)))); return }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Save a file made in the app (a filled Word report): a download in the browser, the share sheet in the Android app. */
export async function saveBlob(name: string, blob: Blob) {
  if (isNative()) { await shareFile(name, blob); return }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Show a stored file: a new tab in the browser, the share sheet (pick a viewer) in the Android app. */
export async function openBlob(name: string, blob: Blob) {
  if (isNative()) { await shareFile(name, blob); return }
  window.open(URL.createObjectURL(blob), '_blank')
}

/** Print the current page. Android's embedded browser cannot print, so the page is exported as a file to open in Chrome and print from there. */
export function printPage(title: string) {
  if (!isNative()) { window.print(); return }
  const css = [...document.querySelectorAll('style')].map(s => s.textContent ?? '').join('\n')
  const body = document.querySelector('main')?.outerHTML ?? document.body.innerHTML
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${css}\n.noprint{display:none!important}</style></head><body>${body}</body></html>`
  shareFile(`${title}.html`, html).catch(e => alert('تعذّر تجهيز الصفحة للطباعة: ' + (e instanceof Error ? e.message : String(e))))
}
