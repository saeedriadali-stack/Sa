import { describe, expect, it } from 'vitest'
import { checkLogin, makeUser, type User } from '../src/lib/auth'
import authSource from '../src/lib/auth.ts?raw'

const input = { username: ' Asmaa ', name: 'د. أسماء', password: 'correct-horse' }

describe('accounts', () => {
  it('registers a normal user, normalises the username and never stores the password', async () => {
    const u = await makeUser([], input)
    expect(u).toMatchObject({ username: 'asmaa', name: 'د. أسماء', role: 'user' })
    expect(JSON.stringify(u)).not.toContain('correct-horse')
    expect(u.hash).toHaveLength(64)
  })
  it('gives two users with the same password different hashes', async () => {
    const a = await makeUser([], input), b = await makeUser([], { ...input, username: 'saeed' })
    expect(a.hash).not.toBe(b.hash)
  })
  it('rejects duplicates, short passwords, bad usernames and a missing name', async () => {
    const a = await makeUser([], input)
    await expect(makeUser([a], { ...input, username: 'ASMAA' })).rejects.toThrow(/مسجَّل/)
    await expect(makeUser([], { ...input, password: '1234567' })).rejects.toThrow(/8/)
    await expect(makeUser([], { ...input, username: 'a b c' })).rejects.toThrow()
    await expect(makeUser([], { ...input, name: ' ' })).rejects.toThrow()
  })
  it('logs in with the right password only, without revealing which usernames exist', async () => {
    const users: User[] = [await makeUser([], input)]
    expect((await checkLogin(users, 'ASMAA', 'correct-horse')).username).toBe('asmaa')
    const wrongPassword = await checkLogin(users, 'asmaa', 'wrong-password').catch((e) => e.message)
    const noSuchUser = await checkLogin(users, 'nobody', 'correct-horse').catch((e) => e.message)
    expect(wrongPassword).toBe(noSuchUser)
  })
  it('grants the developer role only with the developer code', async () => {
    await expect(makeUser([], { ...input, devCode: 'AAAA-BBBB-CCCC' })).rejects.toThrow(/رمز/)
    const code = import.meta.env.VITE_DEV_CODE as string | undefined
    if (code) expect((await makeUser([], { ...input, devCode: code.toLowerCase() })).role).toBe('developer')
    expect(authSource).not.toMatch(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/)
  })
})
