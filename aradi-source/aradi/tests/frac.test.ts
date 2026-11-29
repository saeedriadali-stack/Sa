import { expect, test } from 'vitest'
import { F, add, lcmDen, parse, str, sum } from '../src/lib/frac'

test('fractions stay exact and reduced', () => {
  expect(str(add(F(1, 6), F(1, 3)))).toBe('1/2')
  expect(str(F(4, -8))).toBe('-1/2')
  expect(lcmDen([F(1, 8), F(1, 6)])).toBe(24n)
  expect(str(sum([F(1, 8), F(7, 12), F(7, 24)]))).toBe('1')
  expect(str(parse(' ٣/٨ '))).toBe('3/8')
  expect(() => parse('x')).toThrow()
  expect(() => F(1, 0)).toThrow()
})
