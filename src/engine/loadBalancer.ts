import { createRandom } from './random'

export type Policy = 'random' | 'round-robin' | 'two-choices'

export interface Arrival {
  step: number
  server: number
  /** The servers whose lines were considered. */
  looked: number[]
  /** Requests already waiting or running on that server. */
  ahead: number
  /** The step it was finished or lost, or Infinity if it was still in line when the run ended. */
  leaves: number
  lost: boolean
}

export interface Outcome {
  /** Requests waiting or running on each server, sampled once per step. */
  history: number[][]
  arrivals: Arrival[]
  worstQueue: number
  dropped: number
}

/** A server that dies at this step, taking its queue with it. */
export interface Kill {
  server: number
  step: number
}

export interface Fleet {
  servers: number
  steps: number
  /** A fraction is the chance of one more arrival in that step. */
  arrivalsPerStep: number
  /** Chance that a busy server finishes one request in a step. */
  finishChance: number
  policy: Policy
  seed: number
  kill?: Kill | Kill[]
}

export const simulateFleet = ({ servers, steps, arrivalsPerStep, finishChance, policy, seed, kill = [] }: Fleet): Outcome => {
  const random = createRandom(seed)
  const kills = [kill].flat()
  const queues = Array.from({ length: servers }, (): Arrival[] => [])
  const history: number[][] = []
  const arrivals: Arrival[] = []
  const certain = Math.floor(arrivalsPerStep)
  const extra = arrivalsPerStep - certain
  let turn = 0
  let dropped = 0

  for (let step = 0; step < steps; step++) {
    const alive = queues.map((_, server) => server).filter((server) => !kills.some((dead) => dead.server === server && dead.step <= step))
    for (const { server } of kills.filter((dead) => dead.step === step)) {
      const lost = queues[server].splice(0)
      lost.forEach((arrival) => Object.assign(arrival, { leaves: step, lost: true }))
      dropped += lost.length
    }
    const pick = () => alive[Math.floor(random() * alive.length)]
    const look = () => {
      if (policy === 'round-robin') return [alive[turn++ % alive.length]]
      return policy === 'random' ? [pick()] : [pick(), pick()]
    }
    const count = certain + (extra > 0 && random() < extra ? 1 : 0)
    for (let arrival = 0; arrival < count; arrival++) {
      const looked = look()
      const server = looked.reduce((best, other) => (queues[other].length < queues[best].length ? other : best))
      const joined = { step, server, looked, ahead: queues[server].length, leaves: Infinity, lost: false }
      queues[server].push(joined)
      arrivals.push(joined)
    }
    for (const server of alive) if (queues[server].length > 0 && random() < finishChance) queues[server].shift()!.leaves = step
    history.push(queues.map((queue) => queue.length))
  }
  return { history, arrivals, worstQueue: history.flat().reduce((a, b) => Math.max(a, b), 0), dropped }
}

/** Average time from joining a line to being finished, counted in average jobs. */
export const meanStay = ({ arrivals }: Outcome, finishChance: number) => {
  const finished = arrivals.filter(({ leaves, lost }) => !lost && leaves < Infinity)
  return (finished.reduce((sum, { step, leaves }) => sum + leaves - step + 1, 0) / finished.length) * finishChance
}

/** One request, and each time it had to be sent again because the server holding it died. */
export const followRequest = (arrivals: Arrival[], from: number, resendAfter: number): Arrival[] => {
  const first = arrivals.findIndex(({ step }) => step >= from)
  if (first < 0) return []
  const request = arrivals[first]
  return request.lost ? [request, ...followRequest(arrivals, request.leaves + resendAfter, resendAfter)] : [request]
}
