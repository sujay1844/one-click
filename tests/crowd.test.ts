import { describe, expect, it } from 'vitest'
import { followRequest, meanStay, simulateFleet, type Fleet, type Policy } from '../src/engine/loadBalancer'

const FLEET: Fleet = { servers: 8, steps: 400, arrivalsPerStep: 0.9, finishChance: 1 / 8, policy: 'random', seed: 3 }

describe('requests in the fleet', () => {
  it.each<Policy>(['random', 'round-robin', 'two-choices'])('accounts for every request in every line: %s', (policy) => {
    const { arrivals, history } = simulateFleet({ ...FLEET, policy, kill: [{ server: 1, step: 100 }, { server: 5, step: 200 }] })
    history.forEach((lengths, step) => {
      const counted = lengths.map((_, server) =>
        arrivals.filter((request) => request.server === server && request.step <= step && request.leaves > step).length)
      expect(counted).toEqual(lengths)
    })
  })

  it('serves each line in order', () => {
    const { arrivals } = simulateFleet(FLEET)
    const line = arrivals.filter(({ server }) => server === 2).map(({ leaves }) => leaves)
    expect(line).toEqual([...line].sort((a, b) => a - b))
  })

  it('treats a fraction as a chance of one more arrival', () => {
    const { arrivals } = simulateFleet({ ...FLEET, steps: 20000, arrivalsPerStep: 1.25, finishChance: 1 })
    expect(arrivals.length / 20000).toBeCloseTo(1.25, 1)
  })

  it('joins the shorter of the two lines it looked at', () => {
    const { arrivals, history } = simulateFleet({ ...FLEET, arrivalsPerStep: 1, policy: 'two-choices' })
    for (const { step, looked, ahead } of arrivals.slice(1)) {
      expect(looked).toHaveLength(2)
      expect(ahead).toBe(Math.min(...looked.map((server) => history[step - 1][server])))
    }
  })

  it('keeps stays far shorter with two choices than with one or with turns', () => {
    const stay = (policy: Policy) => meanStay(simulateFleet({ ...FLEET, policy, steps: 60000 }), FLEET.finishChance)
    const [twoChoices, turns, random] = [stay('two-choices'), stay('round-robin'), stay('random')]
    expect(twoChoices).toBeLessThan(turns)
    expect(turns).toBeLessThan(random)
    expect(twoChoices).toBeLessThan(random / 2.5)
  })

  it('leaves the past alone when a server dies, and sends a lost request again', () => {
    const before = simulateFleet(FLEET)
    const target = before.arrivals.find(({ step, leaves }) => step > 200 && leaves > step + 10)!
    const step = target.step + 5
    const after = simulateFleet({ ...FLEET, kill: { server: target.server, step } })
    expect(after.history.slice(0, step)).toEqual(before.history.slice(0, step))
    const [first, second] = followRequest(after.arrivals, target.step, 7)
    expect(first).toMatchObject({ lost: true, leaves: step, server: target.server })
    expect(second.step).toBeGreaterThanOrEqual(step + 7)
    expect(second.server).not.toBe(target.server)
  })
})
