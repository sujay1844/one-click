import { describe, expect, it } from 'vitest'
import {
  acknowledge, append, checksumsAt, COMMIT, commitAt, createDatabase, encodeRecord, flush, pullThePlug, recover, withBlankSpace,
} from '../src/engine/wal'

const lamp = { id: 7, item: 'lamp' }
const before = acknowledge(flush(append(createDatabase(), { id: 6, item: 'sofa' })), 6)
const size = encodeRecord(lamp).length
const moments = Array.from({ length: 201 }, (_, i) => i / 200)

const cutAt = (progress: number, waits: boolean) => {
  const { database, bytesWritten } = commitAt(before, lamp, progress, waits)
  return recover(withBlankSpace(pullThePlug(database, bytesWritten), size))
}

describe('pulling the plug at any moment', () => {
  it('never breaks a promise when the reply waits for the drive', () => {
    expect(moments.flatMap((progress) => cutAt(progress, true).lost)).toEqual([])
  })

  it('always keeps the order before', () => {
    const kept = [true, false].flatMap((waits) => moments.map((progress) => cutAt(progress, waits).replayed[0].id))
    expect(new Set(kept)).toEqual(new Set([6]))
  })

  it('loses the order after the reply when it does not wait', () => {
    moments.forEach((progress) => expect(cutAt(progress, false).lost).toEqual(progress < COMMIT.repliesAt(false) ? [] : [7]))
  })

  it('writes bytes in order, all of them before the reply', () => {
    const written = moments.map((progress) => commitAt(before, lamp, progress, true).bytesWritten)
    expect(written).toEqual(written.toSorted((a, b) => a - b))
    expect(new Set(written).size).toBe(size + 1)
    expect(commitAt(before, lamp, COMMIT.flushed, true).bytesWritten).toBe(size)
  })

  it('catches a torn record by its checksum when blank space follows it', () => {
    const appended = append(before, lamp)
    for (let cut = 4; cut < size; cut++) {
      const { disk } = withBlankSpace(pullThePlug(appended, cut), size)
      const sums = checksumsAt(disk, before.disk.length)!
      expect(sums.actual).not.toBe(sums.claimed)
    }
    const whole = checksumsAt(pullThePlug(appended, size).disk, before.disk.length)!
    expect(whole.actual).toBe(whole.claimed)
    expect(checksumsAt(pullThePlug(appended).disk, before.disk.length)).toBeNull()
  })
})
