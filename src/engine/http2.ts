/** HTTP/2 frames (RFC 9113) and HPACK header compression (RFC 7541), without Huffman coding. */

export type Header = [name: string, value: string]

const STATIC_TABLE: Header[] = [
  [':authority', ''], [':method', 'GET'], [':method', 'POST'], [':path', '/'], [':path', '/index.html'],
  [':scheme', 'http'], [':scheme', 'https'], [':status', '200'], [':status', '204'], [':status', '206'],
  [':status', '304'], [':status', '400'], [':status', '404'], [':status', '500'], ['accept-charset', ''],
  ['accept-encoding', 'gzip, deflate'], ['accept-language', ''], ['accept-ranges', ''], ['accept', ''],
  ['access-control-allow-origin', ''], ['age', ''], ['allow', ''], ['authorization', ''], ['cache-control', ''],
  ['content-disposition', ''], ['content-encoding', ''], ['content-language', ''], ['content-length', ''],
  ['content-location', ''], ['content-range', ''], ['content-type', ''], ['cookie', ''], ['date', ''], ['etag', ''],
  ['expect', ''], ['expires', ''], ['from', ''], ['host', ''], ['if-match', ''], ['if-modified-since', ''],
  ['if-none-match', ''], ['if-range', ''], ['if-unmodified-since', ''], ['last-modified', ''], ['link', ''],
  ['location', ''], ['max-forwards', ''], ['proxy-authenticate', ''], ['proxy-authorization', ''], ['range', ''],
  ['referer', ''], ['refresh', ''], ['retry-after', ''], ['server', ''], ['set-cookie', ''],
  ['strict-transport-security', ''], ['transfer-encoding', ''], ['user-agent', ''], ['vary', ''], ['via', ''],
  ['www-authenticate', ''],
]

export interface EncodedHeader {
  header: Header
  bytes: number[]
  how: 'table' | 'name-from-table' | 'spelled-out'
}

const text = (value: string) => [...new TextEncoder().encode(value)]

/** An integer that starts partway through a byte, after `prefixBits` have been claimed by a flag. */
export const encodeInteger = (value: number, prefixBits: number, flag: number) => {
  const limit = 2 ** prefixBits - 1
  if (value < limit) return [flag | value]
  const bytes = [flag | limit]
  let rest = value - limit
  while (rest >= 128) {
    bytes.push((rest % 128) | 0x80)
    rest = Math.floor(rest / 128)
  }
  return [...bytes, rest]
}

const encodeString = (value: string) => [...encodeInteger(text(value).length, 7, 0), ...text(value)]

/** Newest first, as the RFC numbers them. Eviction is not modelled: one page of headers never fills 4 KB. */
export const encodeHeaders = (headers: Header[], remembered: Header[] = []) => {
  const dynamic = [...remembered]
  const encoded = headers.map((header): EncodedHeader => {
    const [name, value] = header
    const table = [...STATIC_TABLE, ...dynamic]
    const exact = table.findIndex(([n, v]) => n === name && v === value)
    if (exact >= 0) return { header, bytes: encodeInteger(exact + 1, 7, 0x80), how: 'table' }
    const sameName = table.findIndex(([n]) => n === name)
    dynamic.unshift(header)
    if (sameName >= 0) {
      return { header, bytes: [...encodeInteger(sameName + 1, 6, 0x40), ...encodeString(value)], how: 'name-from-table' }
    }
    return { header, bytes: [0x40, ...encodeString(name), ...encodeString(value)], how: 'spelled-out' }
  })
  return { encoded, remembered: dynamic }
}

export const FRAME = { data: 0x0, headers: 0x1 } as const
export const FLAG = { endStream: 0x1, endHeaders: 0x4 } as const

export const encodeFrame = (type: number, flags: number, stream: number, payload: number[]) => [
  (payload.length >> 16) & 0xff, (payload.length >> 8) & 0xff, payload.length & 0xff,
  type,
  flags,
  (stream >>> 24) & 0x7f, (stream >> 16) & 0xff, (stream >> 8) & 0xff, stream & 0xff,
  ...payload,
]
