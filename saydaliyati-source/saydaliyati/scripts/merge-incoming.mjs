// Merges the pharmacist's exported edit files (data/incoming/*.json) into the published data,
// then removes them. Refuses to write anything if the result would be inconsistent.
import { readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'

const dir = new URL('../data/', import.meta.url)
const read = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'))
const KINDS = ['ingredients', 'products', 'symptoms']

const files = readdirSync(new URL('incoming/', dir)).filter((f) => f.endsWith('.json')).sort()
if (files.length === 0) { console.log('No incoming edits.'); process.exit(0) }

const data = Object.fromEntries(KINDS.map((k) => [k, read(`${k}.json`)]))
const categories = new Set(read('categories.json').map((c) => c.id))
let applied = 0

for (const file of files) {
  const { app, edits } = read(`incoming/${file}`)
  if (app !== 'saydaliyati' || !edits) throw new Error(`${file}: not a Saydaliyati export file`)
  for (const kind of KINDS) {
    for (const item of Object.values(edits[kind] ?? {})) {
      const at = data[kind].findIndex((x) => x.id === item.id)
      if (at >= 0) data[kind][at] = item
      else data[kind].push(item)
      applied++
    }
  }
}

const problems = []
const ing = new Map(data.ingredients.map((i) => [i.id, i]))
for (const kind of KINDS) {
  const ids = data[kind].map((x) => x.id)
  if (new Set(ids).size !== ids.length) problems.push(`${kind}: duplicate ids`)
  if (ids.some((id) => !id)) problems.push(`${kind}: an item has no id`)
}
for (const i of data.ingredients) if (!categories.has(i.category)) problems.push(`ingredient ${i.id}: unknown category ${i.category}`)
for (const p of data.products) for (const id of p.ingredientIds) if (!ing.has(id)) problems.push(`product ${p.id}: unknown ingredient ${id}`)
for (const s of data.symptoms) for (const id of s.ingredientIds) if (!ing.get(id)?.otc) problems.push(`symptom ${s.id}: ${id} is not an over-the-counter ingredient`)
if (problems.length) { console.error('Edits rejected, nothing was changed:\n- ' + problems.join('\n- ')); process.exit(1) }

for (const kind of KINDS) writeFileSync(new URL(`${kind}.json`, dir), '[\n' + data[kind].map((x) => JSON.stringify(x)).join(',\n') + '\n]\n')
for (const file of files) unlinkSync(new URL(`incoming/${file}`, dir))
console.log(`Merged ${applied} edit(s) from ${files.length} file(s).`)
