import { describe, expect, it } from 'vitest'
import { PublishError, REPO, publishEdits } from '../src/lib/publish'

const when = new Date('2026-11-30T09:05:07Z')
const fake = (status: number, seen: { url?: string; init?: RequestInit } = {}) =>
  (async (url: string, init?: RequestInit) => { seen.url = url; seen.init = init; return new Response('{}', { status }) }) as unknown as typeof fetch

describe('publishing edits from the app', () => {
  it('commits the edit file to the incoming folder on the published branch, Arabic intact', async () => {
    const seen: { url?: string; init?: RequestInit } = {}
    const json = JSON.stringify({ app: 'saydaliyati', edits: { products: { x: { ar: 'أكامول' } } } })
    const path = await publishEdits(' tok ', json, 'د. أسماء', when, fake(201, seen))
    expect(path).toBe(`${REPO.dataDir}/incoming/edits-20261130T090507.json`)
    expect(seen.url).toBe(`https://api.github.com/repos/${REPO.owner}/${REPO.name}/contents/${path}`)
    expect(seen.init?.method).toBe('PUT')
    expect((seen.init?.headers as Record<string, string>).Authorization).toBe('Bearer tok')
    const body = JSON.parse(String(seen.init?.body))
    expect(body.branch).toBe('main')
    expect(new TextDecoder().decode(Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0)))).toBe(json)
  })
  it('explains a bad token, missing permission and other failures, and never claims success', async () => {
    await expect(publishEdits('t', '{}', 'x', when, fake(401))).rejects.toThrow(/غير صحيح/)
    await expect(publishEdits('t', '{}', 'x', when, fake(404))).rejects.toThrow(/صلاحية/)
    await expect(publishEdits('t', '{}', 'x', when, fake(500))).rejects.toThrow(/500/)
    await expect(publishEdits('  ', '{}', 'x', when, fake(201))).rejects.toBeInstanceOf(PublishError)
    await expect(publishEdits('t', '{}', 'x', when, (async () => { throw new TypeError('offline') }) as unknown as typeof fetch)).rejects.toThrow(/الاتصال/)
  })
})
