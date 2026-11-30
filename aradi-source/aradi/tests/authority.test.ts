import { expect, test } from 'vitest'
import { fetchAuthority, governorateVillages, itemKey, parseTableTitle, villagePostings } from '../src/lib/authority'

const card = (href: string, title: string, date?: string) => `<div class="col-md-3 work_item mb-4"><div class="work_card text-center"><a href="${href}" target="_blank">
  <div class="work_image mb-3"><img src="x.jpg" alt="${title}" /></div><div class="work_title"><h4>${title}</h4>${date ? `<hr /><h6>تاريخ التعليق: ${date}</h6>` : ''}</div></a></div></div>`

test('titles are read whatever shape the office gave them', () => {
  expect(parseTableTitle('جدول حقوق عزون حوض 24 حي 2')).toEqual({ place: 'عزون', blockNo: '24', blockName: undefined, quarterNo: '2', quarter: undefined, extra: undefined })
  expect(parseTableTitle('جداول حقوق كفر ثلث حوض 15 حي 2')).toMatchObject({ place: 'كفر ثلث', blockNo: '15', quarterNo: '2' })
  expect(parseTableTitle('جدول حقوق جيوس حوض قحوش 9 حي ابو سراج الشرقية 2')).toMatchObject({ place: 'جيوس', blockNo: '9', blockName: 'قحوش', quarterNo: '2', quarter: 'ابو سراج الشرقية' })
  expect(parseTableTitle('جدول حقوق حوض قطاين أبو سيف رقم 4 حي 3 بير حنون')).toMatchObject({ place: '', blockNo: '4', blockName: 'قطاين أبو سيف', quarterNo: '3', quarter: 'بير حنون' })
  expect(parseTableTitle('جدول حقوق جيوس حوض 2 حي 2 -قطع 58+59')).toMatchObject({ blockNo: '2', quarterNo: '2', quarter: undefined, extra: 'قطع 58+59' })
  expect(parseTableTitle('جدول حقوق سنيريا حوض 20 حي1')).toMatchObject({ place: 'سنيريا', blockNo: '20', quarterNo: '1' })
  expect(parseTableTitle('جدول حقوق حجة حوض ١٦')).toMatchObject({ place: 'حجة', blockNo: '16', quarterNo: undefined })
  expect(parseTableTitle('جدول حقوق عزون 21 حي 3', 'عزون')).toMatchObject({ place: 'عزون', blockNo: '21', blockName: undefined, quarterNo: '3' })
  expect(parseTableTitle('جدول حقوق الواد الاحمر رقم 9 حي 2 الجنوبي', 'الفندق')).toMatchObject({ place: '', blockNo: '9', blockName: 'الواد الاحمر', quarterNo: '2', quarter: 'الجنوبي' })
  expect(parseTableTitle('اعلان تسوية كفر قدوم')).toBeUndefined(); expect(parseTableTitle('مجلة الوقائع')).toBeUndefined()
})

test('an office page gives its schedules of rights only, with the posting day', () => {
  const html = `<h5 class="work_village_h">مكتب تسوية - عزون</h5>
    <div class="col-md-12 section_3"><div class="mb-2"><h5 class="work_village_h">جداول الحقوق</h5></div><div class="row">
    ${card('https://docs.pla.pna.ps/?file=704-1.pdf', 'جدول حقوق عزون حوض 24 حي 2', '2026-11-12')}${card('https://docs.pla.pna.ps/?file=a b.pdf', 'جدول حقوق حوض الصومعة 8', '2019-02-14')}
    ${card('https://docs.pla.pna.ps/?file=3.pdf', 'جدول حقوق عزون حوض 41 حي 1')}${card('https://docs.pla.pna.ps/?file=4.pdf', 'مجلة الوقائع', '2020-01-01')}</div></div>
    <div class="col-md-12 section_3"><div class="mb-2"><h5 class="work_village_h">اعلانات التسوية</h5></div>${card('https://docs.pla.pna.ps/?file=5.pdf', 'جدول حقوق عزون حوض 99', '2026-01-01')}</div>`
  const r = villagePostings(html)
  expect(r.office).toBe('عزون'); expect(r.undated).toBe(1); expect(r.unread).toEqual(['مجلة الوقائع'])
  expect(r.items).toEqual([
    { village: 'عزون', blockNo: '24', blockName: undefined, quarterNo: '2', quarter: undefined, postedAt: '2026-11-12', title: 'جدول حقوق عزون حوض 24 حي 2', pdf: 'https://docs.pla.pna.ps/?file=704-1.pdf', extra: undefined },
    { village: 'عزون', blockNo: '8', blockName: 'الصومعة', quarterNo: undefined, quarter: undefined, postedAt: '2019-02-14', title: 'جدول حقوق حوض الصومعة 8', pdf: 'https://docs.pla.pna.ps/?file=a%20b.pdf', extra: undefined }])
  expect(villagePostings('<h1>صفحة أخرى</h1>').items).toEqual([])
})

test('the governorate page lists its offices once each', () => {
  const a = (id: number, n: string) => `<a href="https://www.pla.pna.ps/ar/Village/${id}/x"><div class="work_title"><h4>${n}</h4></div></a>`
  expect(governorateVillages(a(77, 'عزون') + a(236, 'جينصافوط ') + a(77, 'عزون') + '<a href="https://www.pla.pna.ps/ar">الرئيسية</a>')).toEqual([{ url: 'https://www.pla.pna.ps/ar/Village/77/x', name: 'عزون' }, { url: 'https://www.pla.pna.ps/ar/Village/236/x', name: 'جينصافوط' }])
})

test('a table already in the register is recognised despite spelling', () => {
  expect(itemKey({ village: 'فلامية', blockNo: '3', quarterNo: '1', postedAt: '2026-01-01' })).toBe(itemKey({ locality: 'فلاميه ', blockNo: '3', quarterNo: '1', postedAt: '2026-01-01' }))
  expect(itemKey({ village: 'عزون', blockNo: '3', postedAt: '2026-01-01' })).not.toBe(itemKey({ village: 'عزون', blockNo: '3', quarterNo: '2', postedAt: '2026-01-01' }))
})

test('the collected file is read, and a missing or broken one is explained', async () => {
  const reply = (status: number, body: unknown) => (async () => ({ ok: status === 200, status, json: async () => body })) as unknown as typeof fetch
  const good = await fetchAuthority('o/r', reply(200, { governorate: 'قلقيلية', fetchedAt: '2026-11-30T00:00:00Z', items: [{ village: 'عزون', blockNo: '24', postedAt: '2026-11-12', title: 't', pdf: 'p' }, { village: 'x', blockNo: '1', postedAt: 'أمس' }, null] }))
  expect(good.items).toHaveLength(1); expect(good.governorate).toBe('قلقيلية')
  await expect(fetchAuthority('o/r', reply(404, {}))).rejects.toThrow('لم تُجمع'); await expect(fetchAuthority('o/r', reply(200, { rows: [] }))).rejects.toThrow('غير مفهوم')
  await expect(fetchAuthority('', reply(200, {}))).rejects.toThrow('مستودع')
})

import { checkPostingDay, doubtNote } from '../src/lib/authority'
test('a posting day the site could not mean is caught from the day the file went up', () => {
  // 1773307139 is 12 March 2026: the table cannot have been posted in November of that year.
  const slip = checkPostingDay('2026-11-25', 'https://docs.pla.pna.ps/?file=305-1773307139.pdf')
  expect(slip).toEqual({ postedAt: '2026-03-12', uploadedAt: '2026-03-12', siteDate: '2026-11-25', doubt: 'after-upload' })
  expect(doubtNote(slip)).toContain('2026-11-25')
  expect(checkPostingDay('2026-11-12', 'https://docs.pla.pna.ps/?file=704-1795511523.pdf')).toEqual({ postedAt: '2026-11-12', uploadedAt: '2026-11-24' })
  expect(checkPostingDay('2020-11-25', 'https://docs.pla.pna.ps/?file=1-1773307139.pdf')).toMatchObject({ postedAt: '2020-11-25', doubt: 'long-before-upload' })
  expect(checkPostingDay('2019-02-14', 'https://docs.pla.pna.ps/?file=385260.pdf')).toEqual({ postedAt: '2019-02-14' }) // an older file name carries no day
  expect(doubtNote({ postedAt: '2026-11-12' })).toBe('')
})
