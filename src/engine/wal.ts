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
