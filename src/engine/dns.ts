/** Real DNS wire format (RFC 1035), so the bytes on screen are the bytes on the wire. */

export interface Field {
  name: string
  start: number
  end: number
  meaning: string
}

export interface Packet {
  bytes: Uint8Array
  fields: Field[]
}

const uint16 = (value: number) => [(value >> 8) & 0xff, value & 0xff]

export const encodeName = (host: string) => {
  const labels = host.replace(/\.$/, '').split('.')
  return [
    ...labels.flatMap((label) => [label.length, ...new TextEncoder().encode(label)]),
    0,
  ]
}

const build = (parts: { name: string; bytes: number[]; meaning: string }[]): Packet => {
  let offset = 0
  const fields = parts.map(({ name, bytes, meaning }) => {
    const start = offset
    offset += bytes.length
    return { name, start, end: offset, meaning }
  })
  return { bytes: Uint8Array.from(parts.flatMap((part) => part.bytes)), fields }
}

const header = (id: number, flags: number, flagsMeaning: string, answers: number) => [
  { name: 'ID', bytes: uint16(id), meaning: 'A random number, so the reply can be matched to the question' },
  { name: 'Flags', bytes: uint16(flags), meaning: flagsMeaning },
  { name: 'Questions', bytes: uint16(1), meaning: 'One question' },
  { name: 'Answers', bytes: uint16(answers), meaning: answers ? 'One answer' : 'No answers yet' },
  { name: 'Authority', bytes: uint16(0), meaning: 'No authority records' },
  { name: 'Additional', bytes: uint16(0), meaning: 'No additional records' },
]

const question = (host: string) => [
  { name: 'Name', bytes: encodeName(host), meaning: `${host}, each part prefixed by its length instead of a dot` },
  { name: 'Type', bytes: uint16(1), meaning: 'A: an IPv4 address, please' },
  { name: 'Class', bytes: uint16(1), meaning: 'IN: the internet' },
]

export const encodeQuery = (host: string, id: number): Packet =>
  build([...header(id, 0x0100, 'A question, and please look it up on my behalf', 0), ...question(host)])

export const encodeAnswer = (host: string, id: number, address: string, ttl: number): Packet =>
  build([
    ...header(id, 0x8180, 'An answer, and yes, I looked it up for you', 1),
    ...question(host),
    { name: 'Name', bytes: [0xc0, 0x0c], meaning: 'A pointer back to byte 12, to avoid repeating the name' },
    { name: 'Type', bytes: uint16(1), meaning: 'A: an IPv4 address' },
    { name: 'Class', bytes: uint16(1), meaning: 'IN: the internet' },
    { name: 'TTL', bytes: [...uint16(ttl >>> 16), ...uint16(ttl)], meaning: `Remember this for ${ttl} seconds` },
    { name: 'Length', bytes: uint16(4), meaning: 'Four bytes follow' },
    { name: 'Address', bytes: address.split('.').map(Number), meaning: address },
  ])

export const decodeName = (bytes: Uint8Array, start: number): { name: string; next: number } => {
  const labels: string[] = []
  let offset = start
  let next: number | null = null
  let jumps = 0
  while (bytes[offset] !== 0) {
    if ((bytes[offset] & 0xc0) === 0xc0) {
      if (++jumps > 16) throw new Error('DNS name has a pointer loop')
      next ??= offset + 2
      offset = ((bytes[offset] & 0x3f) << 8) | bytes[offset + 1]
      continue
    }
    const length = bytes[offset]
    labels.push(new TextDecoder().decode(bytes.subarray(offset + 1, offset + 1 + length)))
    offset += length + 1
  }
  return { name: labels.join('.'), next: next ?? offset + 1 }
}
