import { describe, expect, it } from 'vitest'
import { emptyDb } from '../src/lib/store'
import { addMember, allPerms, changedAreas, checkMember, logged, mayOpen, memberProblem, parseTeam, patchMember, refused, setMemberPass, visibleDb, type Team } from '../src/lib/team'

const empty: Team = { members: [], log: [] }
const db = () => { const d = emptyDb(); d.persons.push({ id: 'p1', name: 'أحمد' } as never); d.docs.push({ id: 'd1', files: [] } as never); d.seizures.push({ id: 's1', name: 'x', files: [] } as never); return d }

describe('office account', () => {
  it('adds an employee who enters only with their own sub-password', async () => {
    const t = await addMember(empty, ' سامر  علي ', '4821', allPerms('view'))
    expect(t.members[0].name).toBe('سامر علي')
    expect(JSON.stringify(t)).not.toContain('4821')
    expect(await checkMember(t.members[0], '4821')).toBe(true)
    expect(await checkMember(t.members[0], '4822')).toBe(false)
    const t2 = await setMemberPass(t, t.members[0].id, 'جديدة1')
    expect(await checkMember(t2.members[0], '4821')).toBe(false)
    expect(await checkMember(t2.members[0], 'جديدة1')).toBe(true)
  })
  it('refuses a repeated name, an empty name and a short sub-password', async () => {
    const t = await addMember(empty, 'أحمد سعيد', '1234', allPerms('edit'))
    expect(memberProblem(t, 'احمد  سعيد', '1234')).toMatch(/بهذا الاسم/)
    expect(memberProblem(t, 'احمد سعيد', null, t.members[0].id)).toBe('')
    expect(memberProblem(t, ' ', '1234')).toMatch(/اسم/)
    await expect(addMember(t, 'منى', '123', allPerms('edit'))).rejects.toThrow(/قصيرة/)
  })
  it('keeps a stopped employee out', async () => {
    const t = await addMember(empty, 'منى', '1234', allPerms('edit'))
    const off = patchMember(t, t.members[0].id, { active: false })
    expect(await checkMember(off.members[0], '1234')).toBe(false)
  })
  it('names the parts a change touches', () => {
    const a = db(); const b = structuredClone(a)
    expect(changedAreas(a, b)).toEqual([])
    b.docs[0].subject = 'جديد'; b.settings.offices.push('مكتب جديد')
    expect(changedAreas(a, b).sort()).toEqual(['archive', 'reports'])
    const c = structuredClone(a); c.settings.office.name = 'x'; c.persons.pop()
    expect(changedAreas(a, c).sort()).toEqual(['land', 'settings'])
  })
  it('lets an employee change only what is open for editing, never the settings', () => {
    const perms = { ...allPerms('view'), archive: 'edit' as const }
    expect(refused(perms, ['archive'])).toEqual([])
    expect(refused(perms, ['archive', 'seizures'])).toEqual(['seizures'])
    expect(refused(allPerms('edit'), ['settings'])).toEqual(['settings'])
  })
  it('empties the parts closed to an employee and leaves the rest', () => {
    const d = db(); const v = visibleDb(d, { ...allPerms('view'), land: 'none', seizures: 'none' })
    expect(v.persons).toEqual([]); expect(v.seizures).toEqual([]); expect(v.docs).toBe(d.docs)
    expect(d.persons).toHaveLength(1)
    expect(visibleDb(d, allPerms('view'))).toBe(d)
  })
  it('opens pages by permission and keeps settings for the manager', () => {
    const perms = { ...allPerms('none'), basins: 'view' as const }
    expect(mayOpen(perms, 'basins')).toBe(true)
    expect(mayOpen(perms, 'doc')).toBe(false)
    expect(mayOpen(perms, 'estate')).toBe(false)
    expect(mayOpen(perms, 'settings')).toBe(false)
    expect(mayOpen(perms, '')).toBe(true); expect(mayOpen(perms, 'suggest')).toBe(true)
    expect(mayOpen(null, 'settings')).toBe(true)
  })
  it('logs entries, folding repeated edits of the same part', () => {
    let t = logged(empty, 'منى', 'in', '2026-12-07T08:00:00Z')
    t = logged(t, 'منى', 'archive', '2026-12-07T08:01:00Z')
    t = logged(t, 'منى', 'archive', '2026-12-07T08:05:00Z')
    t = logged(t, 'منى', 'archive', '2026-12-07T08:30:00Z')
    t = logged(t, 'منى', 'in', '2026-12-07T08:31:00Z')
    expect(t.log.map(e => e.what)).toEqual(['in', 'archive', 'archive', 'in'])
  })
  it('reads a damaged or missing record as no team', () => {
    expect(parseTeam('{oops')).toEqual(empty); expect(parseTeam(null)).toEqual(empty)
    expect(parseTeam(JSON.stringify({ members: [{ id: 'a', name: 'س', pass: { salt: 's', hash: 'h' }, perms: { archive: 'edit' } }] })).members[0].perms.land).toBe('none')
  })
})
