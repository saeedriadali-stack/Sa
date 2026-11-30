// Publishing the developer's signed stop list to their GitHub repository, from the developer's own device.
// The list is public and signed, so reading it needs no secret; only writing it needs the developer's GitHub token.
const KEY = 'aradi-gh-token'
export const ghToken = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
export const setGhToken = (t: string) => { try { if (t.trim()) localStorage.setItem(KEY, t.trim()); else localStorage.removeItem(KEY) } catch { /* storage blocked */ } }

const why = (status: number) => status === 401 ? 'رمز GitHub غير صحيح أو انتهت صلاحيته.' : status === 403 ? 'رمز GitHub لا يملك صلاحية الكتابة على المستودع (Contents: Read and write).'
  : status === 404 ? 'المستودع غير موجود أو الرمز لا يراه.' : status === 409 || status === 422 ? 'تعارض في الحفظ. أعد المحاولة.' : `خطأ من GitHub (${status}).`

export async function publishStopList(repo: string, path: string, token: string, text: string, message = 'Update the Aradi stop list'): Promise<void> {
  const url = `https://api.github.com/repos/${repo}/contents/${path}`
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  let res: Response
  try {
    const cur = await fetch(`${url}?ref=main`, { headers, cache: 'no-store' })
    if (!cur.ok && cur.status !== 404) throw new Error(why(cur.status))
    const sha = cur.ok ? (await cur.json() as { sha?: string }).sha : undefined
    res = await fetch(url, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ message, content: btoa(text + '\n'), branch: 'main', sha }) })
  } catch (e) { throw e instanceof TypeError ? new Error('تعذّر الاتصال بـ GitHub. النشر يحتاج إنترنت.') : e }
  if (!res.ok) throw new Error(why(res.status))
}
