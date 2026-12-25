/**
 * A small write-ahead log that really does recover from having its plug pulled.
 * Records are bytes with a checksum, so a half-written record is detected, not assumed.
 */

export interface OrderRow {
  id: number
  item: string
}

export interface Database {
  /** Durable: survives a power cut. */
  disk: Uint8Array
  /** Written by the database, still in volatile memory. */
  buffer: Uint8Array
  /** Table pages in memory. Lost in a power cut and rebuilt from the log. */
  table: OrderRow[]
  /** Orders whose buyer has been told "confirmed". */
  acknowledged: number[]
}

export interface Recovery {
  database: Database
  replayed: OrderRow[]
  tornBytes: number
  /** Confirmed to the buyer, then forgotten. The one thing a database must never do. */
  lost: number[]
}

const HEADER_BYTES = 8

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0x82f63b78 : value >>> 1
  return value
})

/** CRC-32C, the polynomial PostgreSQL uses for its own log records. */
export const crc32c = (bytes: Uint8Array) => {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff]
  return (crc ^ 0xffffffff) >>> 0
}

const concat = (a: Uint8Array, b: Uint8Array) => {
  const joined = new Uint8Array(a.length + b.length)
  joined.set(a)
  joined.set(b, a.length)
  return joined
}

export const encodeRecord = (row: OrderRow) => {
  const payload = new TextEncoder().encode(JSON.stringify(row))
  const record = new Uint8Array(HEADER_BYTES + payload.length)
  const view = new DataView(record.buffer)
  view.setUint32(0, payload.length)
  view.setUint32(4, crc32c(payload))
  record.set(payload, HEADER_BYTES)
  return record
}

export const readLog = (log: Uint8Array): { rows: OrderRow[]; validBytes: number } => {
  const view = new DataView(log.buffer, log.byteOffset, log.byteLength)
  const rows: OrderRow[] = []
  let offset = 0
  while (offset + HEADER_BYTES <= log.length) {
    const length = view.getUint32(offset)
    const end = offset + HEADER_BYTES + length
    if (length === 0 || end > log.length) break
    const payload = log.subarray(offset + HEADER_BYTES, end)
    if (crc32c(payload) !== view.getUint32(offset + 4)) break
    rows.push(JSON.parse(new TextDecoder().decode(payload)))
    offset = end
  }
  return { rows, validBytes: offset }
}

export const createDatabase = (): Database => ({
  disk: new Uint8Array(),
  buffer: new Uint8Array(),
  table: [],
  acknowledged: [],
})

export const append = (database: Database, row: OrderRow): Database => ({
  ...database,
  buffer: concat(database.buffer, encodeRecord(row)),
  table: [...database.table, row],
})

export const flush = (database: Database): Database => ({
  ...database,
  disk: concat(database.disk, database.buffer),
  buffer: new Uint8Array(),
})

export const acknowledge = (database: Database, id: number): Database => ({
  ...database,
  acknowledged: [...database.acknowledged, id],
})

/** Cut the power. `bytesWritten` is how much of the buffer had reached the disk when it died. */
export const pullThePlug = (database: Database, bytesWritten = 0): Database => ({
  ...database,
  disk: concat(database.disk, database.buffer.subarray(0, bytesWritten)),
  buffer: new Uint8Array(),
  table: [],
})

export const recover = (database: Database): Recovery => {
  const { rows, validBytes } = readLog(database.disk)
  const survivors = new Set(rows.map((row) => row.id))
  return {
    database: { ...database, disk: database.disk.slice(0, validBytes), buffer: new Uint8Array(), table: rows },
    replayed: rows,
    tornBytes: database.disk.length - validBytes,
    lost: database.acknowledged.filter((id) => !survivors.has(id)),
  }
}

/** Log files are made in advance and full of zeros, so a torn record runs into blank space, not the end of the file. */
export const withBlankSpace = (database: Database, bytes: number): Database => ({
  ...database,
  disk: concat(database.disk, new Uint8Array(bytes)),
})

/** The checksum a record claims to have, and the one its bytes really give. Null if there is no record there. */
export const checksumsAt = (log: Uint8Array, offset: number) => {
  if (offset + HEADER_BYTES > log.length) return null
  const view = new DataView(log.buffer, log.byteOffset, log.byteLength)
  const length = view.getUint32(offset)
  if (length === 0) return null
  const start = offset + HEADER_BYTES
  return { claimed: view.getUint32(offset + 4), actual: crc32c(log.subarray(start, start + length)) }
}

/** When each thing happens to an order, as a share of the whole commit. */
export const COMMIT = {
  appended: 0.12,
  flushed: 0.66,
  repliesAt: (waits: boolean) => (waits ? 0.7 : 0.18),
}

/** How many bytes are in flight at once. */
const IN_FLIGHT = 4

/** How far byte `index` of `count` has got on its way to the drive, 0 to 1. */
export const byteTravel = (progress: number, index: number, count: number) => {
  const flushing = (progress - COMMIT.appended) / (COMMIT.flushed - COMMIT.appended)
  return Math.min(1, Math.max(0, (flushing * (count - 1 + IN_FLIGHT) - index) / IN_FLIGHT))
}

/** The database at one moment while `row` is being committed, and how much of its record has reached the drive. */
export const commitAt = (before: Database, row: OrderRow, progress: number, waits: boolean) => {
  if (progress < COMMIT.appended) return { database: before, bytesWritten: 0 }
  const appended = append(before, row)
  const count = appended.buffer.length
  const bytesWritten = waits
    ? Array.from({ length: count }, (_, index) => byteTravel(progress, index, count)).filter((travel) => travel === 1).length
    : 0
  if (progress < COMMIT.repliesAt(waits)) return { database: appended, bytesWritten }
  return { database: acknowledge(waits ? flush(appended) : appended, row.id), bytesWritten }
}
