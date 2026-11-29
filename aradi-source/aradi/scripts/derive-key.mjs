// Prints the PUBLIC developer key for a password read from the ARADI_DEV_PASSWORD environment variable.
// The password itself is never written anywhere.
const password = process.env.ARADI_DEV_PASSWORD
if (!password || password.length < 10) { console.error('كلمة السر مفقودة أو أقصر من عشرة أحرف'); process.exit(1) }
const { deriveDevKey } = await import('../src/lib/license.ts')
console.log((await deriveDevKey(password)).pub)
