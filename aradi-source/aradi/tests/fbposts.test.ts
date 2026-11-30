import { expect, test } from 'vitest'
import { fetchFbPosts, rowsFromPosts } from '../src/lib/fbposts'

const TOWNS = ['عزون', 'حجة', 'كفر ثلث']
const post = (id: string, message: string, createdAt = '2026-11-20', picture?: string) => ({ id, message, createdAt, url: 'https://facebook.com/p/' + id, picture })

test('posts become register rows linked to their post, dated by the text or else by the post', () => {
  const r = rowsFromPosts([
    post('1', 'تعلن دائرة تسوية قلقيلية عن تعليق جدول الحقوق للحوض رقم (24) الحي رقم (2) من أراضي عزون بتاريخ 12/11/2026'),
    post('2', 'تعليق جدول الحقوق للأحواض رقم 3 و 4 من أراضي حجة'),
    post('3', 'كل عام وأنتم بخير'),
    post('4', 'تم تعليق جدول حقوق جديد، التفاصيل في الصورة', '2026-11-22', 'https://img/x.jpg'),
    post('5', '', '2026-11-23', 'https://img/y.jpg'),
  ], TOWNS)
  expect(r.rows.map(x => [x.locality, x.blockNo, x.quarterNo, x.kind, x.postedAt, x.source, x.link])).toEqual([
    ['عزون', '24', '2', 'rights', '2026-11-12', 'facebook', 'https://facebook.com/p/1'],
    ['حجة', '3', undefined, 'rights', '2026-11-20', 'facebook', 'https://facebook.com/p/2'], ['حجة', '4', undefined, 'rights', '2026-11-20', 'facebook', 'https://facebook.com/p/2']])
  expect(r.unread.map(p => p.id)).toEqual(['4', '5']) // about tables but no block in the text; greetings are ignored
})

test('the collected file is read, and a missing token is explained to the admin', async () => {
  const reply = (status: number, body: unknown) => (async () => ({ ok: status === 200, status, json: async () => body })) as unknown as typeof fetch
  const f = await fetchFbPosts('o/r', reply(200, { page: 'دائرة تسوية قلقيلية', fetchedAt: 'x', posts: [post('1', 'نص'), { id: 2 }, null, post('3', 'y', 'أمس')] }))
  expect(f.posts.map(p => p.id)).toEqual(['1']); expect(f.problem).toBeUndefined()
  expect((await fetchFbPosts('o/r', reply(200, { posts: [], problem: 'token-expired' }))).problem).toBe('token-expired')
  await expect(fetchFbPosts('o/r', reply(404, {}))).rejects.toThrow('لم يُربط'); await expect(fetchFbPosts('o/r', reply(200, {}))).rejects.toThrow('غير مفهوم')
})
