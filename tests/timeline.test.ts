import { describe, expect, it } from 'vitest'
import { formatMs, slowed } from '../src/engine/format'
import { buildTimeline, CHAPTERS, phaseAt, type Settings } from '../src/engine/timeline'

const settings: Settings = {
  holdMs: 90, pollingHz: 1000, busyMs: 0, addressKnownBy: 'resolver', warmConnection: false,
  home: { name: 'New York', lat: 40.71, lon: -74.01 }, server: { name: 'London', lat: 51.51, lon: -0.13 },
  doubleClick: false, useKeys: true, flush: true, drive: 'datacentre', plugPulled: false, refreshHz: 60,
}
const total = (changes: Partial<Settings>) => buildTimeline({ ...settings, ...changes }).total

describe('timeline', () => {
  it('has no gaps and adds up', () => {
    const { segments, total } = buildTimeline(settings)
    expect(segments.map(({ chapter }) => chapter)).toEqual([...CHAPTERS])
    segments.slice(1).forEach((segment, i) => {
      expect(segment.start).toBeCloseTo(segments[i].start + segments[i].duration)
    })
    expect(segments.reduce((sum, { duration }) => sum + duration, 0)).toBeCloseTo(total)
  })

  it('moves time forward smoothly through every phase', () => {
    for (const segment of buildTimeline(settings).segments) {
      const times = Array.from({ length: 201 }, (_, i) => phaseAt(segment, i / 200).time)
      expect(times[0]).toBeCloseTo(segment.start)
      expect(times[200]).toBeCloseTo(segment.start + segment.duration)
      expect(times.every((time, i) => i === 0 || time >= times[i - 1])).toBe(true)
    }
  })

  it('charges three round trips cold and one warm', () => {
    const { roundTrip } = buildTimeline(settings)
    const setUp = total({ addressKnownBy: 'browser' }) - total({ warmConnection: true })
    expect(setUp).toBeGreaterThan(2 * roundTrip)
    expect(setUp).toBeLessThan(2 * roundTrip + 2)
  })

  it('makes every slower choice slower', () => {
    expect(total({ busyMs: 200 }) - total({})).toBeCloseTo(200)
    expect(total({ pollingHz: 125 })).toBeGreaterThan(total({}))
    expect(total({ drive: 'consumer' })).toBeGreaterThan(total({}))
    expect(total({ flush: false })).toBeLessThan(total({}))
    expect(total({ refreshHz: 120 })).toBeLessThan(total({}))
  })

  it('decides how the story ends', () => {
    const outcome = (changes: Partial<Settings>) => buildTimeline({ ...settings, ...changes }).outcome
    expect(outcome({})).toBe('confirmed')
    expect(outcome({ plugPulled: true })).toBe('confirmed')
    expect(outcome({ plugPulled: true, flush: false })).toBe('lost')
    expect(outcome({ doubleClick: true })).toBe('confirmed')
    expect(outcome({ doubleClick: true, useKeys: false })).toBe('charged-twice')
  })
})

describe('formatting', () => {
  it('picks readable units', () => {
    expect([0, 0.0004, 0.05, 1.5, 90, 312, 1400].map(formatMs)).toEqual(['0', '400 ns', '50 µs', '1.5 ms', '90 ms', '312 ms', '1.4 s'])
  })

  it('stretches time a million times', () => {
    expect(slowed(0.001)).toBe('1 second')
    expect(slowed(1)).toBe('16 minutes 40 seconds')
    expect(slowed(90)).toBe('1 day 1 hour')
    expect(slowed(3600)).toBe('41 days 16 hours')
    expect(slowed(3599.9999)).toBe('41 days 16 hours')
    expect(slowed(0.0599999)).toBe('1 minute')
  })
})
