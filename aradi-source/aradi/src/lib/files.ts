/** Uploaded papers live in IndexedDB on this device; the main database only keeps their ids. */
const DB = 'aradi-files', STORE = 'files'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('تعذّر فتح مخزن الملفات'))
  })
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode); const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req.result); tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('تعذّر حفظ الملف'))
    })
  } finally { db.close() }
}
export const putFile = (id: string, blob: Blob) => run('readwrite', s => s.put(blob, id))
export const getFile = (id: string) => run<Blob | undefined>('readonly', s => s.get(id))
export const deleteFile = (id: string) => run('readwrite', s => s.delete(id))
export const clearFiles = () => run('readwrite', s => s.clear())

const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(blob) })
/** Files as data URLs, for putting them inside a backup. Ids with no stored file are skipped. */
export async function dumpFiles(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const id of ids) { const b = await getFile(id); if (b) out[id] = await toDataUrl(b) }
  return out
}
export async function restoreFiles(files: Record<string, string>) {
  for (const [id, url] of Object.entries(files)) {
    if (typeof url !== 'string' || !url.startsWith('data:')) continue
    await putFile(id, await (await fetch(url)).blob())
  }
}
