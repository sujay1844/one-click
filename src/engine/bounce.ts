import { createRandom } from './random'

/** A moment when the metal contacts change state, in microseconds after first touch. */
export interface Edge {
  at: number
  closed: boolean
}

/** Contacts closing: they touch, spring apart, and settle within `settleAfter`. */
export const bounce = (seed: number, settleAfter: number): Edge[] => {
  const random = createRandom(seed)
  const pairs = 3 + Math.floor(random() * 4)
  const times = Array.from({ length: pairs * 2 }, () => random() ** 1.6 * settleAfter).toSorted((a, b) => a - b)
  return [{ at: 0, closed: true }, ...times.map((at, index) => ({ at, closed: index % 2 === 1 }))]
}

/** Firmware that reports a press at once, then ignores the switch for `lockout` microseconds. */
export const countPresses = (edges: Edge[], lockout: number) => {
  let presses = 0
  let ignoreUntil = -Infinity
  for (const { at, closed } of edges) {
    if (!closed || at < ignoreUntil) continue
    presses++
    ignoreUntil = at + lockout
  }
  return presses
}
