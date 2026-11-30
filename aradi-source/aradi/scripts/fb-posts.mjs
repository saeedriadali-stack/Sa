// Collects the department's own Facebook page posts through Facebook's official Graph API, using a Page access token
// that the page's admin created and stored as the repository secret FB_PAGE_TOKEN. The token never leaves that secret.
// Usage: FB_PAGE_TOKEN=… node scripts/fb-posts.mjs <output.json> [previous.json]
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const [, , out, previous] = process.argv
const token = process.env.FB_PAGE_TOKEN?.trim()
if (!out) { console.error('usage: fb-posts.mjs <output.json> [previous.json]'); process.exit(2) }
const old = previous && existsSync(previous) ? JSON.parse(readFileSync(previous, 'utf8')) : undefined
const save = file => { writeFileSync(out, JSON.stringify(file, null, 1) + '\n') }
// What the app is told when the page cannot be read, so the admin sees why inside the app; the posts already collected are kept.
const giveUp = (problem, detail) => { console.error(detail); if (old?.problem !== problem) save({ ...(old ?? { page: '', posts: [] }), problem, fetchedAt: new Date().toISOString() }); else if (old) save(old); process.exit(0) }
if (!token) giveUp('no-token', 'FB_PAGE_TOKEN is not set: nothing to read.')

const KEEP_DAYS = 400, MAX_PAGES = 6
const since = Math.floor(Date.now() / 1000) - KEEP_DAYS * 86400
let url = `https://graph.facebook.com/me/posts?fields=id,message,created_time,permalink_url,full_picture&limit=50&since=${since}&access_token=${encodeURIComponent(token)}`
const posts = []; let page = ''
try {
  const me = await (await fetch(`https://graph.facebook.com/me?fields=id,name&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(30000) })).json()
  if (me.error) giveUp(me.error.code === 190 ? 'token-expired' : 'token-refused', `Facebook refused the token: ${me.error.message}`)
  page = me.name ?? ''
  for (let n = 0; url && n < MAX_PAGES; n++) {
    const res = await (await fetch(url, { signal: AbortSignal.timeout(45000) })).json()
    if (res.error) giveUp(res.error.code === 190 ? 'token-expired' : res.error.code === 10 || res.error.code === 200 ? 'token-permission' : 'token-refused', `Facebook refused the request: ${res.error.message}`)
    for (const p of res.data ?? []) posts.push({ id: String(p.id), message: typeof p.message === 'string' ? p.message : '', createdAt: String(p.created_time ?? '').slice(0, 10), url: p.permalink_url ?? '', picture: p.full_picture ?? undefined })
    url = res.paging?.next
  }
} catch (e) { console.error(`Could not reach Facebook: ${e.message}`); process.exit(1) } // a network failure is not the token's fault: try again next run

// Picture links expire and change on every read; they are not part of what makes a post new.
const core = list => JSON.stringify(list.map(({ picture: _p, ...rest }) => rest))
const same = old && !old.problem && old.page === page && core(old.posts ?? []) === core(posts)
save({ page, fetchedAt: same ? old.fetchedAt : new Date().toISOString(), posts: same ? old.posts : posts })
console.log(`${page}: ${posts.length} posts in the last ${KEEP_DAYS} days. ${same ? 'Nothing new.' : 'The file has new content.'}`)
