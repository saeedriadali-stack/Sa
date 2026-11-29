// Turns the one-file build into a headless fragment (title + style + root + script) for hosts
// that wrap pages in their own document skeleton.
import { readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync(new URL('../dist-single/index.html', import.meta.url), 'utf8')
const styles = [...html.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0]).join('\n')
const scripts = [...html.matchAll(/<script[^>]*>[\s\S]*?<\/script>/g)].map((m) => m[0]).join('\n')
const out = `<title>صيدليتي</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n${styles}\n<div id="root"></div>\n${scripts}\n`
writeFileSync(new URL('../dist-single/saydaliyati.html', import.meta.url), out)
console.log('fragment', (out.length / 1024).toFixed(0) + ' KB')
