import { describe, expect, it } from 'vitest'
import { createTree, depthFor, insert, levels, search, type Node } from '../src/engine/btree'
import { createRandom } from '../src/engine/random'
import { acknowledge, append, crc32c, createDatabase, encodeRecord, flush, pullThePlug, recover } from '../src/engine/wal'

const shuffled = (count: number, seed: number) => {
  const random = createRandom(seed)
  return Array.from({ length: count }, (_, i) => ({ i, r: random() })).toSorted((a, b) => a.r - b.r).map(({ i }) => i)
}

describe('b-tree', () => {
  it.each([3, 4, 7, 50])('finds every key, sorted and balanced, at order %i', (order) => {
    const keys = shuffled(500, order)
    const tree = keys.reduce((t, key) => insert(t, key).tree, createTree(order))
    const rows = levels(tree)
    const leaves = rows[rows.length - 1]
    expect(leaves.every((node) => node.kind === 'leaf')).toBe(true)
    expect(leaves.flatMap((node) => node.keys)).toEqual(keys.toSorted((a, b) => a - b))
    expect(keys.every((key) => search(tree, key).found)).toBe(true)
    expect(search(tree, -1).found || search(tree, 500).found || search(tree, 3.5).found).toBe(false)
    expect(search(tree, 250).path).toHaveLength(rows.length)
    const all = rows.flat()
    expect(new Set(all.map((node) => node.id)).size).toBe(all.length)
    expect(all.every((node: Node) => node.keys.length <= order)).toBe(true)
  })

  it('ignores duplicates and leaves the original tree alone', () => {
    const tree = insert(createTree(4), 9).tree
    expect(insert(tree, 9).tree.root).toEqual(tree.root)
    insert(tree, 10)
    expect(tree.root.keys).toEqual([9])
  })

  it('needs four page reads for a billion rows at a fan-out of 200', () => {
    expect(depthFor(1e9, 200)).toBe(4)
    expect(depthFor(200 ** 3, 200)).toBe(3)
  })
})

describe('write-ahead log', () => {
  const row = { id: 7, item: 'lamp' }

  it('matches the published CRC-32C check value', () => {
    expect(crc32c(new TextEncoder().encode('123456789'))).toBe(0xe3069283)
  })

  it('keeps a flushed order through a power cut', () => {
    const database = acknowledge(flush(append(createDatabase(), row)), 7)
    const recovery = recover(pullThePlug(database))
    expect(recovery.database.table).toEqual([row])
    expect(recovery.lost).toEqual([])
  })

  it('loses a confirmed order when the flush was skipped', () => {
    const recovery = recover(pullThePlug(acknowledge(append(createDatabase(), row), 7)))
    expect(recovery.lost).toEqual([7])
  })

  it('discards a torn record at every possible cut, and never the one before it', () => {
    const safe = flush(append(createDatabase(), { id: 1, item: 'mug' }))
    const size = encodeRecord(row).length
    for (let cut = 0; cut < size; cut++) {
      const recovery = recover(pullThePlug(append(safe, row), cut))
      expect(recovery.database.table.map(({ id }) => id)).toEqual([1])
      expect(recovery.tornBytes).toBe(cut)
    }
    expect(recover(pullThePlug(append(safe, row), size)).database.table).toHaveLength(2)
  })
})
