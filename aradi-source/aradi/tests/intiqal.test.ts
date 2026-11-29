import { expect, test } from 'vitest'
import { str, sum } from '../src/lib/frac'
import { solveIntiqal, type INode } from '../src/lib/intiqal'
import type { Rel } from '../src/lib/types'

const n = (key: string, rel: Rel, alive = true, children: INode[] = []): INode => ({ key, rel, alive, children })
function solve(nodes: INode[]) {
  const r = solveIntiqal(nodes)
  if (!r.ok) return r.message
  expect(str(sum(r.shares.map(x => x.share)))).toBe('1')
  return Object.fromEntries(r.shares.map(x => [x.key, str(x.share)]))
}

test('first degree: equal shares and representation', () => {
  expect(solve([n('w', 'wife'), n('s', 'son'), n('d', 'daughter')])).toEqual({ w: '1/4', s: '3/8', d: '3/8' })
  expect(solve([n('s', 'son'), n('d', 'daughter', false, [n('g1', 'son'), n('g2', 'daughter')]), n('x', 'son', false)]))
    .toEqual({ s: '1/2', g1: '1/4', g2: '1/4' })
  expect(solve([n('h', 'husband'), n('f', 'father'), n('m', 'mother'), n('s1', 'son'), n('s2', 'son')]))
    .toEqual({ h: '1/4', f: '1/6', m: '1/6', s1: '5/24', s2: '5/24' })
  expect(solve([n('s', 'son', true, [n('g', 'son')]), n('b', 'brotherFull')])).toEqual({ s: '1', g: '0', b: '0' })
})

test('second degree: halves by side', () => {
  expect(solve([n('w', 'wife'), n('f', 'father'), n('b', 'brotherFull'), n('ms', 'sisterMat')])).toEqual({ w: '1/2', f: '1/4', b: '1/8', ms: '1/8' })
  expect(solve([n('m', 'mother'), n('pb', 'brotherPat')])).toEqual({ m: '1/2', pb: '1/2' })
  expect(solve([n('m', 'mother')])).toEqual({ m: '1' })
  expect(solve([n('b', 'brotherFull'), n('pb', 'brotherPat'), n('ms', 'sisterMat')])).toEqual({ b: '1/2', pb: '1/4', ms: '1/4' })
})

test('spouse alone, third degree and empty', () => {
  expect(solve([n('w', 'wife')])).toEqual({ w: '1' })
  expect(typeof solve([n('u', 'uncleFull')])).toBe('string')
  expect(typeof solve([n('s', 'son', false)])).toBe('string')
})
