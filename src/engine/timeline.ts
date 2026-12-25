import { FIGURES } from './figures'
import { fibreMs, greatCircleKm, type Place } from './geo'

export const CHAPTERS = [
  'switch', 'queue', 'target', 'name', 'secret', 'bytes', 'glass',
  'crowd', 'once', 'page', 'promise', 'electrons', 'light',
] as const
export type ChapterId = (typeof CHAPTERS)[number]

export interface Settings {
  holdMs: number
  pollingHz: 125 | 1000
  busyMs: number
  /** Who already knows the shop’s address. */
  addressKnownBy: 'browser' | 'resolver' | 'nobody'
  warmConnection: boolean
  home: Place
  server: Place
  doubleClick: boolean
  useKeys: boolean
  flush: boolean
  drive: 'datacentre' | 'consumer'
  plugPulled: boolean
  refreshHz: 60 | 120
}

export interface Phase {
  name: string
  duration: number
}

export interface Segment {
  chapter: ChapterId
  item: string
  start: number
  duration: number
  /** Each phase gets an equal share of the scroll, however long it lasts. */
  phases: Phase[]
}

export type Outcome = 'confirmed' | 'charged-twice' | 'lost'

export interface Timeline {
  segments: Segment[]
  /** From first touch of the contacts to light leaving the screen. */
  total: number
  roundTrip: number
  outcome: Outcome
  /** Flash is programmed after the reply has left when the drive has capacitors, so it is not on your bill. */
  flashIsLater: boolean
}

const LOOKUP_MS = { browser: 0, resolver: FIGURES.dnsMs.value, nobody: FIGURES.dnsMissMs.value }

/** Between two cities, before anyone's home connection is added. */
export const backboneRoundTripMs = (from: Place, to: Place) =>
  2 * fibreMs(greatCircleKm(from, to), FIGURES.refractiveIndex.value, FIGURES.detour.value)

export const roundTripMs = (home: Place, server: Place) =>
  backboneRoundTripMs(home, server) + FIGURES.accessRoundTripMs.value + FIGURES.wifiMs.value

const outcomeOf = ({ flush, plugPulled, doubleClick, useKeys }: Settings): Outcome => {
  if (plugPulled && !flush) return 'lost'
  if (doubleClick && !useKeys) return 'charged-twice'
  return 'confirmed'
}

const flushMs = ({ flush, drive }: Settings) => {
  if (!flush) return 0
  return drive === 'datacentre' ? FIGURES.flushDatacentreMs.value : FIGURES.flushConsumerMs.value
}

export const buildTimeline = (settings: Settings): Timeline => {
  const { holdMs, pollingHz, busyMs, addressKnownBy, warmConnection, home, server, refreshHz } = settings
  const roundTrip = roundTripMs(home, server)
  const flashIsLater = settings.drive === 'datacentre' || !settings.flush

  const steps: Record<ChapterId, [item: string, ...phases: [name: string, ms: number][]]> = {
    // `click` fires on release. Waiting for the next poll costs half an interval on average.
    switch: [
      'Your finger',
      ['bounce', Math.min(holdMs, FIGURES.bounceMs.value)],
      ['hold', Math.max(0, holdMs - FIGURES.bounceMs.value)],
      ['report', FIGURES.releaseMs.value + 500 / pollingHz + FIGURES.osInputMs.value],
    ],
    queue: ['Waiting in line', ['wait', busyMs]],
    target: ['Finding the button', ['hit', FIGURES.hitTestMs.value], ['handle', FIGURES.handlerMs.value]],
    name: ['Looking up the address', ['ask', warmConnection ? 0 : LOOKUP_MS[addressKnownBy]]],
    // TCP costs one round trip and TLS 1.3 costs another before the request can leave.
    secret: [
      'Agreeing on a secret',
      ['connect', warmConnection ? 0 : roundTrip],
      ['agree', warmConnection ? 0 : roundTrip + FIGURES.cryptoMs.value],
    ],
    bytes: ['Packing the order', ['encode', FIGURES.encodeMs.value]],
    glass: ['Glass, there', ['travel', roundTrip / 2]],
    crowd: ['Choosing a server', ['choose', FIGURES.balancerMs.value]],
    once: ['Checking the order', ['check', FIGURES.serverMs.value + FIGURES.zoneTripMs.value]],
    page: ['Finding the lamp', ['search', FIGURES.queryMs.value]],
    promise: ['Making a promise', ['flush', flushMs(settings)]],
    electrons: ['Trapping electrons', ['program', 0]],
    light: [
      'Glass, back, and light',
      ['travel', roundTrip / 2],
      ['render', FIGURES.renderMs.value],
      ['display', refreshHz === 60 ? FIGURES.display60Ms.value : FIGURES.display120Ms.value],
    ],
  }

  let clock = 0
  const segments = CHAPTERS.map((chapter): Segment => {
    const [item, ...named] = steps[chapter]
    const phases = named.map(([name, duration]) => ({ name, duration }))
    const duration = phases.reduce((sum, phase) => sum + phase.duration, 0)
    const start = clock
    clock += duration
    return { chapter, item, start, duration, phases }
  })
  return { segments, total: clock, roundTrip, outcome: outcomeOf(settings), flashIsLater }
}

/** Which phase a scroll position falls in, and how far through it is. */
export const phaseAt = ({ start, phases }: Segment, progress: number) => {
  const scaled = Math.min(1, Math.max(0, progress)) * phases.length
  const index = Math.min(phases.length - 1, Math.floor(scaled))
  const within = scaled - index
  const before = phases.slice(0, index).reduce((sum, { duration }) => sum + duration, 0)
  return { index, name: phases[index].name, within, time: start + before + within * phases[index].duration }
}
