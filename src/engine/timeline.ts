import { depthFor } from './btree'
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
  dnsCached: boolean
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

export interface Segment {
  chapter: ChapterId
  item: string
  start: number
  duration: number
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

const TABLE_ROWS = 1e9
const FAN_OUT = 200

export const roundTripMs = (home: Place, server: Place) =>
  2 * (fibreMs(greatCircleKm(home, server), FIGURES.refractiveIndex.value, FIGURES.detour.value) + FIGURES.accessMs.value)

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
  const { holdMs, pollingHz, busyMs, dnsCached, warmConnection, home, server, refreshHz } = settings
  const roundTrip = roundTripMs(home, server)
  const flashIsLater = settings.drive === 'datacentre' || !settings.flush

  const durations: Record<ChapterId, [item: string, ms: number]> = {
    // `click` fires on release. Waiting for the next poll costs half an interval on average.
    switch: ['Your finger', holdMs + 500 / pollingHz + FIGURES.osInputMs.value],
    queue: ['Waiting in line', busyMs],
    target: ['Finding the button', FIGURES.hitTestMs.value + FIGURES.handlerMs.value],
    name: ['Looking up the address', dnsCached || warmConnection ? 0 : FIGURES.dnsMs.value],
    // TCP costs one round trip and TLS 1.3 costs another before the request can leave.
    secret: ['Agreeing on a secret', warmConnection ? 0 : 2 * roundTrip + FIGURES.cryptoMs.value],
    bytes: ['Packing the order', FIGURES.encodeMs.value],
    glass: ['Glass, there', roundTrip / 2],
    crowd: ['Choosing a server', FIGURES.balancerMs.value],
    once: ['Checking the order', FIGURES.serverMs.value],
    page: ['Finding the lamp', depthFor(TABLE_ROWS, FAN_OUT) * FIGURES.pageReadMs.value],
    promise: ['Making a promise', flushMs(settings)],
    electrons: ['Trapping electrons', 0],
    light: ['Glass, back, and light', roundTrip / 2 + FIGURES.renderMs.value + 500 / refreshHz + FIGURES.pixelMs.value],
  }

  let clock = 0
  const segments = CHAPTERS.map((chapter): Segment => {
    const [item, duration] = durations[chapter]
    const start = clock
    clock += duration
    return { chapter, item, start, duration }
  })
  return { segments, total: clock, roundTrip, outcome: outcomeOf(settings), flashIsLater }
}
