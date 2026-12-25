import { describe, expect, it } from 'vitest'
import { FULL_SIZE, routeTo } from '../src/engine/btree'

describe('full-size index', () => {
  it.each([[1e3, 2], [1e5, 2], [1e6, 3], [1e8, 4], [1e9, 4]])('reaches a row among %i in %i pages', (rows, pages) => {
    expect(routeTo(rows, Math.floor(rows / 3))).toHaveLength(pages)
  })

  it('keeps about 75 MB above the leaves for a billion rows', () => {
    const inner = routeTo(1e9, 0).slice(0, -1).reduce((sum, { pages }) => sum + pages, 0)
    expect((inner * FULL_SIZE.pageBytes) / 1024 ** 2).toBeCloseTo(75, 0)
  })

  it.each([0, 366, 367, 104_594, 104_595, 617_283_950, 999_999_999])('follows the entries down to row %i', (row) => {
    const route = routeTo(1e9, row)
    const { leafEntries, innerEntries } = FULL_SIZE
    const arrived = route.reduce((page, { slot }, level) => page * (level === route.length - 1 ? leafEntries : innerEntries) + slot, 0)
    expect(arrived).toBe(row)
    expect(route[0].pages).toBe(1)
    expect(route.every(({ slot, entries }) => slot < entries)).toBe(true)
    expect(route.slice(1).every(({ page }, level) => page % innerEntries === route[level].slot)).toBe(true)
  })
})
