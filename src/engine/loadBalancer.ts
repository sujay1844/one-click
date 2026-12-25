import { createRandom } from './random'

export type Policy = 'random' | 'round-robin' | 'two-choices'

export interface Outcome {
  /** Requests waiting or running on each server, sampled once per step. */
  history: number[][]
  worstQueue: number
  dropped: number
}

export interface Fleet {
  servers: number
  steps: number
  arrivalsPerStep: number
  /** Chance that a busy server finishes one request in a step. */
  finishChance: number
  policy: Policy
  seed: number
  /** A server that dies at this step, taking its queue with it. */
  kill?: { server: number; step: number }
}

export const simulateFleet = ({ servers, steps, arrivalsPerStep, finishChance, policy, seed, kill }: Fleet): Outcome => {
  const random = createRandom(seed)
  const queues = Array.from({ length: servers }, () => 0)
  const history: number[][] = []
  let turn = 0
  let dropped = 0

  for (let step = 0; step < steps; step++) {
    const alive = queues.map((_, server) => server).filter((server) => !kill || server !== kill.server || step < kill.step)
    if (kill?.step === step) {
      dropped += queues[kill.server]
      queues[kill.server] = 0
    }
    const pick = () => alive[Math.floor(random() * alive.length)]
    for (let arrival = 0; arrival < arrivalsPerStep; arrival++) {
      if (policy === 'round-robin') {
        queues[alive[turn++ % alive.length]]++
        continue
      }
      const first = pick()
      if (policy === 'random') {
        queues[first]++
        continue
      }
      const second = pick()
      queues[queues[second] < queues[first] ? second : first]++
    }
    for (const server of alive) if (queues[server] > 0 && random() < finishChance) queues[server]--
    history.push([...queues])
  }
  return { history, worstQueue: Math.max(...history.flat()), dropped }
}
