import { describe, expect, it } from 'vitest'
import {
  bytesToLevels, checkBytes, decodeText, encodeText, leak, LEVEL_BITS, levelsToBytes, program, readLevels, repair, THRESHOLDS,
} from '../src/engine/flash'
import { createRandom } from '../src/engine/random'

const TEXTS = ['', 'a', 'ab', 'Lamp, $48', 'Größe ½, 台灯 × 1, 💡', '\0\n\u007f', 'x'.repeat(1000)]

const randomText = (seed: number) => {
  const random = createRandom(seed)
  return Array.from({ length: Math.floor(random() * 60) }, () => {
    const code = Math.floor(random() * 0x10ffff)
    return code >= 0xd800 && code <= 0xdfff ? '?' : String.fromCodePoint(code)
  }).join('')
}

const store = (text: string, seed = 1) => program(encodeText(text), seed).history.at(-1)!
const read = (charges: number[]) => decodeText(readLevels(charges))
const bitsApart = (a: string, b: string) => [...a].filter((bit, i) => bit !== b[i]).length

describe('flash cells', () => {
  it('gives eight different meanings to eight levels, one bit apart', () => {
    expect(new Set(LEVEL_BITS).size).toBe(8)
    expect(THRESHOLDS).toHaveLength(7)
    LEVEL_BITS.slice(1).forEach((bits, i) => expect(bitsApart(bits, LEVEL_BITS[i])).toBe(1))
  })

  it('reads back whatever text was written', () => {
    TEXTS.forEach((text) => expect(read(store(text))).toBe(text))
    Array.from({ length: 200 }, (_, seed) => randomText(seed)).forEach((text, seed) => expect(read(store(text, seed))).toBe(text))
  })

  it('puts three bits in a cell', () => {
    expect(encodeText('Lamp, $48')).toHaveLength(24)
  })

  it('only ever adds charge, and leaves a cell alone once it passes', () => {
    const levels = encodeText('Lamp, $48')
    const { history, stoppedAt } = program(levels, 3)
    levels.forEach((level, cell) => {
      const charges = history.map((row) => row[cell])
      charges.slice(1).forEach((charge, i) => expect(charge).toBeGreaterThanOrEqual(charges[i]))
      expect(charges[stoppedAt[cell]]).toBe(charges.at(-1))
      if (level > 0) expect(charges[stoppedAt[cell] - 1]).toBeLessThan(level - 0.25)
    })
    expect(Math.max(...stoppedAt)).toBe(history.length - 1)
  })

  it('is the same every time for the same seed', () => {
    expect(store('Lamp', 9)).toEqual(store('Lamp', 9))
    expect(store('Lamp', 9)).not.toEqual(store('Lamp', 10))
  })
})

describe('leaking charge', () => {
  it('does no harm at first, then breaks the text', () => {
    const charges = store('Lamp, $48')
    expect(read(leak(charges, 0, 5))).toBe('Lamp, $48')
    expect(read(leak(charges, 0.01, 5))).toBe('Lamp, $48')
    expect(read(leak(charges, 0.3, 5))).not.toBe('Lamp, $48')
  })

  it('leaves every cell erased once all the charge is gone', () => {
    expect(readLevels(leak(store('Lamp'), 2, 5)).every((level) => level === 0)).toBe(true)
  })

  it('costs one bit when a cell slips by one level', () => {
    const levels = encodeText('Lamp, $48')
    const slipped = levels.with(7, levels[7] - 1)
    const wrong = levelsToBytes(levels).reduce((sum, byte, i) => sum + bitsApart(byte.toString(2).padStart(8, '0'), levelsToBytes(slipped)[i].toString(2).padStart(8, '0')), 0)
    expect(wrong).toBe(1)
  })
})

describe('check bits', () => {
  const bytes = new TextEncoder().encode('Lamp, $48')
  const checks = checkBytes(bytes)

  it('changes nothing when nothing is wrong', () => {
    expect(repair(bytes, checks)).toEqual({ bytes, repaired: 0 })
  })

  it('repairs any single wrong bit', () => {
    bytes.forEach((byte, i) => {
      for (let bit = 0; bit < 8; bit++) expect(repair(bytes.with(i, byte ^ (1 << bit)), checks)).toEqual({ bytes, repaired: 1 })
    })
  })

  it('leaves the data alone when the wrong bit is a check bit', () => {
    expect(repair(bytes, checks.with(0, checks[0] ^ 0x10)).bytes).toEqual(bytes)
  })

  it('cannot repair two wrong bits in one byte', () => {
    expect(repair(bytes.with(0, bytes[0] ^ 0b11), checks).bytes).not.toEqual(bytes)
  })

  it('survives being stored in cells itself', () => {
    const cells = program(bytesToLevels(checks), 4).history.at(-1)!
    expect(levelsToBytes(readLevels(cells)).slice(0, checks.length)).toEqual(checks)
  })
})
