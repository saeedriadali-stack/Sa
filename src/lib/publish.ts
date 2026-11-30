// Publishing edits straight from the app. The developer's edit file is committed to the repository's
// incoming folder through the GitHub API; the Publish workflow then merges it, tests it and deploys,
// so everyone gets the change a couple of minutes later. The access token stays on the developer's device.

export const REPO = { owner: 'saeedriadali-stack', name: 'Sa', branch: 'main', dataDir: 'saydaliyati-source/saydaliyati/data' }

export class PublishError extends Error {}

function base64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

export async function publishEdits(token: string, json: string, by: string, now = new Date(), fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!token.trim()) throw new PublishError('أدخل رمز النشر أولاً.')
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..+/, '')
  const path = `${REPO.dataDir}/incoming/edits-${stamp}.json`
  let res: Response
  try {
    res = await fetchImpl(`https://api.github.com/repos/${REPO.owner}/${REPO.name}/contents/${path}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token.trim()}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: `Edits from ${by}`, content: base64(json), branch: REPO.branch }),
    })
  } catch {
    throw new PublishError('تعذّر الاتصال. تأكد من الإنترنت ثم أعد المحاولة. تعديلاتك ما زالت محفوظة على هذا الجهاز.')
  }
  if (res.status === 401) throw new PublishError('رمز النشر غير صحيح أو انتهت صلاحيته. أنشئ رمزاً جديداً وأدخله.')
  if (res.status === 403 || res.status === 404) throw new PublishError('رمز النشر لا يملك صلاحية الكتابة على مستودع التطبيق.')
  if (!res.ok) throw new PublishError(`لم يُقبل النشر (خطأ ${res.status}). تعديلاتك ما زالت محفوظة على هذا الجهاز.`)
  return path
}
