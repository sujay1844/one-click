import { describe, expect, it } from 'vitest'
import { fibreMs, greatCircleKm, vacuumMs } from '../src/engine/geo'
import { encodeFrame, encodeHeaders, encodeInteger, FLAG, FRAME, type Header } from '../src/engine/http2'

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
