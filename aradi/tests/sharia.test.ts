import { expect, test } from 'vitest'
import { str, sum } from '../src/lib/frac'
import { solveSharia, type Claimant, type Cls } from '../src/lib/sharia'
import { DEFAULT_SETTINGS, type Gender } from '../src/lib/types'

const FEMALE = new Set(['wife', 'daughter', 'mother', 'grandmotherPat', 'grandmotherMat', 'sisterFull', 'sisterPat', 'sisterMat'])
/** "son", "wife#2", "sonLine:f@2" (class : gender @ depth). */
function c(spec: string): Claimant {
  const [rest, depth] = spec.split('@'); const [head, g] = rest.split(':'); const cls = head.split('#')[0] as Cls
  return { key: spec, cls, gender: (g as Gender) ?? (FEMALE.has(cls) ? 'f' : 'm'), depth: depth ? Number(depth) : 1 }
}
function solve(specs: string[], settings = DEFAULT_SETTINGS) {
  const r = solveSharia(specs.map(c), settings)
  if (!r.ok) return r.message
  expect(str(sum(r.shares.map(x => x.share)))).toBe('1')
  for (const x of r.shares) expect(x.reason.length).toBeGreaterThan(3)
  return Object.fromEntries(r.shares.map(x => [x.key, str(x.share)]))
}

test('spouse with children', () => {
  expect(solve(['wife', 'son', 'daughter'])).toEqual({ wife: '1/8', son: '7/12', daughter: '7/24' })
  expect(solve(['wife#1', 'wife#2', 'wife#3', 'brotherFull'])).toEqual({ 'wife#1': '1/12', 'wife#2': '1/12', 'wife#3': '1/12', brotherFull: '3/4' })
})

test('awl', () => {
  expect(solve(['husband', 'daughter#1', 'daughter#2', 'mother'])).toEqual({ husband: '3/13', 'daughter#1': '4/13', 'daughter#2': '4/13', mother: '2/13' })
})

test('the two umariyya cases', () => {
  expect(solve(['husband', 'father', 'mother'])).toEqual({ husband: '1/2', mother: '1/6', father: '1/3' })
  expect(solve(['wife', 'father', 'mother'])).toEqual({ wife: '1/4', mother: '1/4', father: '1/2' })
})

test('daughters, son-line and sisters', () => {
  expect(solve(['daughter', 'sonLine:f@2', 'sisterFull'])).toEqual({ daughter: '1/2', 'sonLine:f@2': '1/6', sisterFull: '1/3' })
  expect(solve(['daughter#1', 'daughter#2', 'sonLine:f@2', 'sonLine:m@3'])).toEqual({ 'daughter#1': '1/3', 'daughter#2': '1/3', 'sonLine:f@2': '1/9', 'sonLine:m@3': '2/9' })
  expect(solve(['son', 'sonLine:m@2'])).toEqual({ son: '1', 'sonLine:m@2': '0' })
  expect(solve(['father', 'daughter'])).toEqual({ father: '1/2', daughter: '1/2' })
  expect(solve(['daughter#1', 'daughter#2', 'sonLine:f@2', 'uncleFull'])).toEqual({ 'daughter#1': '1/3', 'daughter#2': '1/3', 'sonLine:f@2': '0', uncleFull: '1/3' })
})

test('radd', () => {
  expect(solve(['mother', 'daughter'])).toEqual({ mother: '1/4', daughter: '3/4' })
  expect(solve(['wife', 'mother', 'daughter'])).toEqual({ wife: '1/8', mother: '7/32', daughter: '21/32' })
  expect(solve(['wife'])).toEqual({ wife: '1' })
  expect(typeof solve(['wife'], { ...DEFAULT_SETTINGS, raddToSpouse: false })).toBe('string')
})

test('siblings', () => {
  expect(solve(['sisterFull', 'sisterPat', 'uncleFull'])).toEqual({ sisterFull: '1/2', sisterPat: '1/6', uncleFull: '1/3' })
  expect(solve(['mother', 'brotherFull#1', 'brotherFull#2', 'father'])).toEqual({ mother: '1/6', 'brotherFull#1': '0', 'brotherFull#2': '0', father: '5/6' })
  expect(solve(['brotherFull@2', 'brotherPat'])).toEqual({ 'brotherFull@2': '0', brotherPat: '1' })
  expect(solve(['sisterFull#1', 'sisterFull#2', 'sisterPat', 'brotherPat'])).toEqual({ 'sisterFull#1': '1/3', 'sisterFull#2': '1/3', sisterPat: '1/9', brotherPat: '2/9' })
  expect(solve(['brotherMat', 'sisterMat', 'unclePat'])).toEqual({ brotherMat: '1/6', sisterMat: '1/6', unclePat: '2/3' })
  expect(solve(['unclePat@2', 'uncleFull@3'])).toEqual({ 'unclePat@2': '1', 'uncleFull@3': '0' })
})

test('the shared case follows the setting', () => {
  const heirs = ['husband', 'mother', 'brotherMat#1', 'brotherMat#2', 'brotherFull']
  expect(solve(heirs)).toEqual({ husband: '1/2', mother: '1/6', 'brotherMat#1': '1/6', 'brotherMat#2': '1/6', brotherFull: '0' })
  expect(solve(heirs, { ...DEFAULT_SETTINGS, mushtaraka: true })).toEqual({ husband: '1/2', mother: '1/6', 'brotherMat#1': '1/9', 'brotherMat#2': '1/9', brotherFull: '1/9' })
})

test('grandparents', () => {
  expect(solve(['grandfather', 'brotherFull'])).toEqual({ grandfather: '1', brotherFull: '0' })
  expect(typeof solve(['grandfather', 'brotherFull'], { ...DEFAULT_SETTINGS, grandfatherBlocksSiblings: false })).toBe('string')
  expect(solve(['grandmotherMat', 'grandmotherPat', 'son'])).toEqual({ grandmotherMat: '1/12', grandmotherPat: '1/12', son: '5/6' })
  expect(solve(['father', 'grandmotherPat', 'grandmotherMat'])).toEqual({ father: '5/6', grandmotherPat: '0', grandmotherMat: '1/6' })
})

test('refuses instead of guessing', () => {
  expect(typeof solve([])).toBe('string')
  expect(typeof solve(['brotherFull:f@2'])).toBe('string')
})
