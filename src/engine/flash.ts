import { createRandom } from './random'

/**
 * A row of TLC flash cells. Charge is measured in levels: 0 is erased, and a cell programmed to level 5 holds about 5.
 * Real drives also scramble the bits and split each cell's three bits between three pages. This model does neither.
 */

const BITS_PER_CELL = 3
const DATA_BITS = 8
const CHECK_BITS = 4

/** The bits each level stands for. Neighbors differ by one bit, so slipping one level costs one bit, not three. */
export const LEVEL_BITS = ['111', '110', '100', '000', '010', '011', '001', '101']

/** Seven thresholds separate eight levels. */
export const THRESHOLDS = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5]

const PULSE = 0.45
const VERIFY_BELOW = 0.25

export interface Programmed {
  /** Every cell's charge after each pulse, starting from erased. */
  history: number[][]
  /** The pulse after which each cell passed its check and was left alone. */
  stoppedAt: number[]
}

export interface Repair {
  bytes: Uint8Array
  /** Bytes in which the check bits found something to fix. */
  repaired: number
}

const byteBits = (byte: number) => byte.toString(2).padStart(DATA_BITS, '0')

const chunks = (bits: string, size: number) =>
  Array.from({ length: Math.ceil(bits.length / size) }, (_, i) => bits.slice(i * size, (i + 1) * size))

export const bytesToLevels = (bytes: Uint8Array) =>
  chunks([...bytes].map(byteBits).join(''), BITS_PER_CELL).map((bits) => LEVEL_BITS.indexOf(bits.padEnd(BITS_PER_CELL, '1')))

export const levelsToBytes = (levels: number[]) => {
  const bits = levels.map((level) => LEVEL_BITS[level]).join('')
  return Uint8Array.from({ length: Math.floor(bits.length / DATA_BITS) }, (_, i) => parseInt(bits.slice(i * DATA_BITS, (i + 1) * DATA_BITS), 2))
}

/** Incremental step pulse programming: pulse, verify, repeat, and stop pulsing each cell once it passes. */
export const program = (targets: number[], seed: number): Programmed => {
  const random = createRandom(seed)
  const speeds = targets.map(() => 0.85 + random() * 0.3)
  const passes = (charge: number, cell: number) => targets[cell] === 0 || charge >= targets[cell] - VERIFY_BELOW
  const history = [targets.map(() => 0)]
  const stoppedAt = targets.map((target): number => (target === 0 ? 0 : -1))
  while (stoppedAt.includes(-1)) {
    const charges = history.at(-1)!.map((charge, cell) =>
      stoppedAt[cell] >= 0 ? charge : charge + PULSE * speeds[cell] * (0.9 + random() * 0.2))
    history.push(charges)
    charges.forEach((charge, cell) => {
      if (stoppedAt[cell] < 0 && passes(charge, cell)) stoppedAt[cell] = history.length - 1
    })
  }
  return { history, stoppedAt }
}

/** Each cell loses about `amount` of its charge, some faster than others, so the fullest cells slip first. */
export const leak = (charges: number[], amount: number, seed: number) => {
  const random = createRandom(seed)
  return charges.map((charge) => charge * Math.max(0, 1 - amount * (0.6 + random() * 0.8)))
}

export const readLevels = (charges: number[]) =>
  charges.map((charge) => THRESHOLDS.filter((threshold) => charge >= threshold).length)

export const encodeText = (text: string) => bytesToLevels(new TextEncoder().encode(text))

export const decodeText = (levels: number[]) => new TextDecoder().decode(levelsToBytes(levels))

/** Hamming (12,8): data sits at the positions that are not powers of two, numbered from 1. */
const DATA_POSITIONS = [3, 5, 6, 7, 9, 10, 11, 12]

const syndrome = (byte: number) =>
  DATA_POSITIONS.reduce((sum, position, i) => (byte & (0x80 >> i) ? sum ^ position : sum), 0)

/** Four check bits per byte, packed two to a byte. Real drives use far stronger codes with far fewer spare bits. */
export const checkBytes = (bytes: Uint8Array) =>
  Uint8Array.from({ length: Math.ceil(bytes.length / 2) }, (_, i) =>
    (syndrome(bytes[2 * i]) << CHECK_BITS) | (2 * i + 1 < bytes.length ? syndrome(bytes[2 * i + 1]) : 0))

/** Fixes one wrong bit in each byte. Two wrong bits in the same byte are beyond it. */
export const repair = (bytes: Uint8Array, checks: Uint8Array): Repair => {
  const errors = Array.from(bytes, (byte, i) => syndrome(byte) ^ ((checks[i >> 1] >> (i % 2 ? 0 : CHECK_BITS)) & 0xf))
  return {
    bytes: bytes.map((byte, i) => {
      const position = DATA_POSITIONS.indexOf(errors[i])
      return position < 0 ? byte : byte ^ (0x80 >> position)
    }),
    repaired: errors.filter(Boolean).length,
  }
}
