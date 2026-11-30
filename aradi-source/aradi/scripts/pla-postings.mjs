// Collects the Land Authority's posted schedules of rights for one governorate into a JSON file the app reads.
// Usage: node --experimental-strip-types scripts/pla-postings.mjs <governorate page URL> <output.json> [previous.json]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { governorateName, governorateVillages, villagePostings } from '../src/lib/authority.ts'

const [, , page, out, previous] = process.argv
if (!page || !out) { console.error('usage: pla-postings.mjs <governorate page URL> <output.json> [previous.json]'); process.exit(2) }
const wait = ms => new Promise(r => setTimeout(r, ms))
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try { const res = await fetch(url, { headers: { 'User-Agent': 'aradi-postings/1 (settlement office register)', 'Accept-Language': 'ar' }, signal: AbortSignal.timeout(45000) }); if (!res.ok) throw new Error(`HTTP ${res.status}`); return await res.text() }
    catch (e) { if (attempt >= 4) throw new Error(`${url}: ${e.message}`); await wait(attempt * 3000) }
  }
}

const home = await get(page); const offices = governorateVillages(home)
if (!offices.length) { console.error('No offices found on the governorate page; its layout may have changed.'); process.exit(1) }
const items = []; let undated = 0; const unread = []
for (const o of offices) {
  const r = villagePostings(await get(o.url)); items.push(...r.items); undated += r.undated; unread.push(...r.unread)
  console.log(`${o.name}: ${r.items.length} dated, ${r.undated} undated${r.unread.length ? `, ${r.unread.length} unread` : ''}`)
  await wait(400) // one request at a time, unhurried: this is a small public site
}
items.sort((a, b) => b.postedAt.localeCompare(a.postedAt) || a.village.localeCompare(b.village, 'ar') || Number(a.blockNo) - Number(b.blockNo) || Number(a.quarterNo ?? 0) - Number(b.quarterNo ?? 0))
if (unread.length) console.log('Titles not understood:\n  ' + unread.join('\n  '))
console.log(`Total: ${items.length} tables from ${offices.length} offices (${undated} without a date were left out).`)

// A page that suddenly lists far fewer tables is more likely a broken read than a real change: keep the last good file.
const old = previous && existsSync(previous) ? JSON.parse(readFileSync(previous, 'utf8')) : undefined
if (old?.items?.length && items.length < old.items.length * 0.6) { console.error(`Only ${items.length} tables read where ${old.items.length} were known; not replacing the file.`); process.exit(1) }
if (!items.length) { console.error('No tables read.'); process.exit(1) }
const same = old && JSON.stringify(old.items) === JSON.stringify(items)
writeFileSync(out, JSON.stringify({ source: page, governorate: governorateName(home), fetchedAt: same ? old.fetchedAt : new Date().toISOString(), items }, null, 1) + '\n')
console.log(same ? 'Nothing new since the last run.' : 'The file has new content.')
