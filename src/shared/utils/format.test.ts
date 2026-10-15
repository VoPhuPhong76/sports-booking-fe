import { describe, expect, it } from 'vitest'
import { initials, readPage } from './format'

describe('URL pagination', () => {
  it('rejects malformed, negative and overflowing pages', () => {
    for (const value of ['-1', '1.5', 'abc', 'Infinity', '999999999999999999999'])
      expect(readPage(value)).toBe(0)
    expect(readPage(null)).toBe(0)
    expect(readPage('3')).toBe(3)
  })
  it('formats account initials', () => {
    expect(initials('Vo Phu Phong')).toBe('PP')
    expect(initials('   ')).toBe('')
  })
})
