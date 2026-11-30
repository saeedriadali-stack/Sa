import { expect, test, vi } from 'vitest'
import { audioExt, deliver, describe, flush, loadOutbox, saveOutbox, type Suggestion } from '../src/lib/outbox'

const from = { name: 'أحمد محمد', device: 'dev-1', office: 'مكتب عزون', phone: '0599' }
const s = (x: Partial<Suggestion>): Suggestion => ({ id: 'a', kind: 'idea', text: 'أضيفوا بحثاً بالاسم', createdAt: '2026-11-30T09:15:00.000Z', status: 'pending', attempts: 0, ...x })

test('a suggestion reads the same whichever way it is sent', () => {
  expect(describe(s({ where: 'صفحة القطع' }), from)).toBe('اقتراح من أحمد محمد — مكتب عزون\nالتاريخ: 2026-11-30 09:15\nيخص: صفحة القطع\n\nأضيفوا بحثاً بالاسم\n\nهاتف: 0599\nمعرّف الجهاز: dev-1')
  expect(describe(s({ kind: 'problem', text: ' ', audioId: 'f', seconds: 12 }), { name: 'س', device: 'd' })).toContain('مرفق تسجيل صوتي (12 ثانية)\n\n(بلا نص)')
  expect(['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg', ''].map(audioExt)).toEqual(['webm', 'm4a', 'ogg', 'webm'])
})

test('delivery marks what arrived, keeps what did not, and never resends', async () => {
  const sent: string[] = []
  const post = async (_url: string, body: string) => { const id = JSON.parse(body).id; sent.push(id); return id === 'bad' ? { ok: false, error: 'لا إنترنت' } : { ok: true } }
  const list = [s({ id: 'ok' }), s({ id: 'bad' }), s({ id: 'old', status: 'sent', sentAt: 'x', attempts: 1 })]
  const once = await flush(list, 'https://inbox', from, post, () => 'NOW')
  expect(once.map(x => [x.id, x.status, x.attempts, x.lastError ?? ''])).toEqual([['ok', 'sent', 1, ''], ['bad', 'pending', 1, 'لا إنترنت'], ['old', 'sent', 1, '']])
  expect(sent).toEqual(['ok', 'bad']); expect(once[0].sentAt).toBe('NOW')
  const twice = await flush(once, 'https://inbox', from, post); expect(sent).toEqual(['ok', 'bad', 'bad']); expect(twice[1].attempts).toBe(2)
  expect(await flush(list, '', from, post)).toBe(list)
  const body = JSON.parse(JSON.stringify(await (await import('../src/lib/outbox')).payload(s({ id: 'p' }), from)))
  expect(body).toMatchObject({ app: 'aradi', id: 'p', kind: 'اقتراح', name: 'أحمد محمد', device: 'dev-1', audio: '', text: 'أضيفوا بحثاً بالاسم' }); expect(body.body).toContain('معرّف الجهاز')
})

test('keeps a suggestion added while a send is in flight, and does not bring back a deleted one', async () => {
    const mem = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) })
    const mk = (id: string) => ({ id, kind: 'idea' as const, text: id, createdAt: '2026-11-30T00:00:00Z', status: 'pending' as const, attempts: 0 })
    saveOutbox([mk('a'), mk('b')])
    const run = deliver('https://inbox', { name: 'n', device: 'd' }, async () => { if (!loadOutbox().some(s => s.id === 'c')) saveOutbox([mk('c'), ...loadOutbox().filter(s => s.id !== 'b')]); return { ok: true } })
    const after = await run
    expect(after.map(s => [s.id, s.status])).toEqual([['c', 'pending'], ['a', 'sent']])
    expect(loadOutbox().map(s => s.id)).toEqual(['c', 'a'])
  vi.unstubAllGlobals()
})
