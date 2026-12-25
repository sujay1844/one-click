import { describe, expect, it } from 'vitest'
import { encodeQuery } from '../src/engine/dns'
import { fibreMs, greatCircleKm, vacuumMs } from '../src/engine/geo'
import { encodeFrame, encodeHeaders, encodeInteger, FLAG, FRAME, type Header } from '../src/engine/http2'
import { FIGURES } from '../src/engine/figures'
import { backboneRoundTripMs } from '../src/engine/timeline'

const hex = (bytes: number[]) => Buffer.from(bytes).toString('hex')

describe('hpack', () => {
  it('encodes integers as in RFC 7541 C.1', () => {
    expect(encodeInteger(10, 5, 0)).toEqual([10])
    expect(encodeInteger(1337, 5, 0)).toEqual([31, 154, 10])
    expect(encodeInteger(42, 8, 0)).toEqual([42])
  })

  it('matches the three consecutive requests in RFC 7541 C.3', () => {
    const base = (scheme: string, path: string): Header[] => [
      [':method', 'GET'], [':scheme', scheme], [':path', path], [':authority', 'www.example.com'],
    ]
    const requests: [Header[], string][] = [
      [base('http', '/'), '828684410f7777772e6578616d706c652e636f6d'],
      [[...base('http', '/'), ['cache-control', 'no-cache']], '828684be58086e6f2d6361636865'],
      [[...base('https', '/index.html'), ['custom-key', 'custom-value']], '828785bf400a637573746f6d2d6b65790c637573746f6d2d76616c7565'],
    ]
    let remembered: Header[] = []
    for (const [headers, expected] of requests) {
      const result = encodeHeaders(headers, remembered)
      expect(hex(result.encoded.flatMap(({ bytes }) => bytes))).toBe(expected)
      remembered = result.remembered
    }
  })

  it('writes a nine-byte frame header', () => {
    expect(hex(encodeFrame(FRAME.data, FLAG.endStream, 1, [0xaa, 0xbb]))).toBe('000002000100000001aabb')
  })
})

describe('distance', () => {
  const newYork = { name: 'New York', lat: 40.71, lon: -74.01 }
  const london = { name: 'London', lat: 51.51, lon: -0.13 }

  it('knows how far London is', () => {
    expect(greatCircleKm(newYork, london)).toBeGreaterThan(5560)
    expect(greatCircleKm(newYork, london)).toBeLessThan(5580)
    expect(greatCircleKm(london, london)).toBe(0)
  })

  it('never beats light in a vacuum', () => {
    const km = greatCircleKm(newYork, london)
    expect(fibreMs(km, 1.468, 1)).toBeCloseTo(vacuumMs(km) * 1.468)
  })
})

describe('dns', () => {
  it('matches the worked query in RFC 8484', () => {
    expect(Buffer.from(encodeQuery('www.example.com', 0).bytes).toString('base64url')).toBe('AAABAAABAAAAAAAAA3d3dwdleGFtcGxlA2NvbQAAAQAB')
  })
})

describe('round trips', () => {
  const at = (lat: number, lon: number) => ({ name: '', lat, lon })
  const newYork = at(40.71, -74.01), london = at(51.51, -0.13), sanFrancisco = at(37.77, -122.42), washington = at(38.9, -77.04)

  // Averages published by WonderNetwork, read on 25 December 2026.
  it.each([
    ['New York to London', newYork, london, 70],
    ['San Francisco to Washington', sanFrancisco, washington, 67.7],
    ['New York to San Francisco', newYork, sanFrancisco, 62.4],
    ['San Francisco to Tokyo', sanFrancisco, at(35.68, 139.69), 104.2],
    ['London to Singapore', london, at(1.35, 103.82), 162.7],
    ['Mumbai to Washington', at(19.08, 72.88), washington, 212.5],
    ['London to Sydney', london, at(-33.87, 151.21), 267.8],
  ])('%s is within 30%% of the measured time', (_, from, to, measured) => {
    const ratio = backboneRoundTripMs(from, to) / measured
    expect(ratio).toBeGreaterThan(0.7)
    expect(ratio).toBeLessThan(1.3)
  })
})

describe('figures', () => {
  it('all have a source or admit to being an assumption', () => {
    for (const { source, assumption } of Object.values(FIGURES)) expect(Boolean(source) !== Boolean(assumption)).toBe(true)
  })
})
