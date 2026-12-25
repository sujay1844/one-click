import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { FIGURES } from '../engine/figures'
import { formatMs } from '../engine/format'
import {
  acknowledge, append, byteTravel, checksumsAt, COMMIT, commitAt, createDatabase, encodeRecord, flush, pullThePlug, recover,
  withBlankSpace, type OrderRow, type Recovery,
} from '../engine/wal'
import { progressOf, useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Choice, Result } from '../ui/controls'
import './Promise.css'

const EARLIER: OrderRow[] = [{ id: 5, item: 'tawa' }, { id: 6, item: 'UPS' }]
const YOURS: OrderRow = { id: 7, item: 'lamp' }
const ORDERS = [...EARLIER, YOURS]
const BEFORE = EARLIER.reduce((database, row) => acknowledge(flush(append(database, row)), row.id), createDatabase())
const RECORD = encodeRecord(YOURS)

const CELL = { width: 38, height: 30 }
const COLUMNS = 10
const LEFT = 14
const BOX = { x: 4, width: 400 }
const MEMORY_LOG = 160
const DRIVE_LOG = 372
const LANE = 442
const SCREEN = { x: 236, y: 6, width: 240, height: 48 }

const cellAt = (index: number, top: number) => ({
  x: LEFT + (index % COLUMNS) * CELL.width,
  y: top + Math.floor(index / COLUMNS) * CELL.height,
})

/** Letters as letters, and the length and checksum at the front as the raw numbers they are. */
const show = (byte: number, index: number) => (index < 8 ? byte.toString(16).padStart(2, '0') : String.fromCharCode(byte))
const hex = (value: number) => value.toString(16).padStart(8, '0')

interface Outage {
  recovery: Recovery
  /** Bytes of your record that were on the drive when the power went. */
  kept: number
  told: boolean
  checksums: ReturnType<typeof checksumsAt>
}

const cutPower = (progress: number, waits: boolean): Outage => {
  const { database, bytesWritten } = commitAt(BEFORE, YOURS, progress, waits)
  const survivor = withBlankSpace(pullThePlug(database, bytesWritten), RECORD.length)
  return {
    recovery: recover(survivor),
    kept: bytesWritten,
    told: database.acknowledged.includes(YOURS.id),
    checksums: checksumsAt(survivor.disk, BEFORE.disk.length),
  }
}

/** The stages of a restart: dark, then one per log record, then finished. */
const FINISHED = ORDERS.length + 1
const STAGE_MS = [1300, 700, 700, 1500]

const survived = ({ recovery }: Outage) => recovery.replayed.some(({ id }) => id === YOURS.id)
const wasLost = ({ recovery }: Outage) => recovery.lost.includes(YOURS.id)

const stageCaption = (outage: Outage, stage: number) => {
  if (stage === 0) return 'Power off'
  if (stage <= EARLIER.length) return `Order ${ORDERS[stage - 1].id}: checksum matches`
  if (stage === FINISHED) return survived(outage) ? 'Order 7 is back' : wasLost(outage) ? 'Order 7 is lost' : 'Order 7 was not saved'
  if (survived(outage)) return 'Order 7: checksum matches'
  return outage.checksums ? 'Order 7: checksum is wrong' : 'Nothing more in the log'
}

const liveCaption = (progress: number, waits: boolean) => {
  if (progress < COMMIT.appended) return 'Writing it in memory'
  const { bytesWritten } = commitAt(BEFORE, YOURS, progress, waits)
  if (!waits) return progress < COMMIT.repliesAt(false) ? 'Written in memory' : 'Only in memory so far'
  return bytesWritten < RECORD.length ? `${bytesWritten} of ${RECORD.length} bytes on the drive` : 'Safely on the drive'
}

const Byte = ({ byte, index, top, className, text }: { byte: number; index: number; top: number; className: string; text: string }) => {
  const { x, y } = cellAt(index, top)
  return (
    <>
      <rect className={className} x={x + 1} y={y + 1} width={CELL.width - 2} height={CELL.height - 2} />
      <text className={text} x={x + CELL.width / 2} y={y + 22} textAnchor="middle">{show(byte, index)}</text>
    </>
  )
}

const Row = ({ row, x, y, width, className, hidden }: { row: OrderRow; x: number; y: number; width: number; className: string; hidden?: boolean }) => (
  <g visibility={hidden ? 'hidden' : undefined}>
    <rect className={className} x={x} y={y} width={width} height="32" />
    <text className="on-solid" x={x + width / 2} y={y + 22} textAnchor="middle">{row.id} {row.item}</text>
  </g>
)

const Box = ({ y, height, name, children }: { y: number; height: number; name: string; children?: ReactNode }) => (
  <>
    <rect className="part" x={BOX.x} y={y} width={BOX.width} height={height} />
    <text className="strong" x={LEFT} y={y + 26}>{name}</text>
    {children}
  </>
)

const Capacitors = () => (
  <g>
    {[0, 1].map((index) => (
      <g key={index} transform={`translate(${336 + index * 33} 295)`}>
        <rect className="solid" width="24" height="22" />
        <path className="part" d="M6 22 v8 M18 22 v8" />
      </g>
    ))}
  </g>
)

interface SceneProps {
  waits: boolean
  backup: boolean
  outage: Outage | null
  stage: number
  onPress: () => void
}

const Scene = ({ waits, backup, outage, stage, onPress }: SceneProps) => {
  const inMemory = useRef<SVGGElement>(null)
  const moving = useRef<SVGGElement>(null)
  const yourRow = useRef<SVGGElement>(null)
  const reply = useRef<SVGCircleElement>(null)
  const trail = useRef<SVGPathElement>(null)
  const confirmed = useRef<SVGGElement>(null)
  const caption = useRef<SVGTextElement>(null)
  const replyFrom = waits ? DRIVE_LOG + 45 : MEMORY_LOG + 45

  const drawLive = (progress: number) => {
    const count = RECORD.length
    const written = (progress / COMMIT.appended) * count
    Array.from(inMemory.current!.children).forEach((cell, index) => {
      cell.setAttribute('visibility', index < written ? 'visible' : 'hidden')
    })
    Array.from(moving.current!.children).forEach((cell, index) => {
      const travel = waits ? byteTravel(progress, index, count) : 0
      cell.setAttribute('visibility', travel > 0 ? 'visible' : 'hidden')
      cell.setAttribute('transform', `translate(0 ${(travel - 1) * (DRIVE_LOG - MEMORY_LOG)})`)
    })
    yourRow.current!.setAttribute('visibility', progress >= COMMIT.appended ? 'visible' : 'hidden')

    const leaves = COMMIT.repliesAt(waits)
    const sent = Math.min(1, Math.max(0, (progress - leaves) / 0.2))
    const length = LANE - BOX.x - BOX.width + replyFrom - SCREEN.y - SCREEN.height
    const covered = sent * length
    const across = Math.min(LANE - BOX.x - BOX.width, covered)
    const up = covered - across
    const [x, y] = [BOX.x + BOX.width + across, replyFrom - up]
    reply.current!.setAttribute('visibility', sent > 0 && sent < 1 ? 'visible' : 'hidden')
    reply.current!.setAttribute('cx', String(x))
    reply.current!.setAttribute('cy', String(y))
    trail.current!.setAttribute('d', sent > 0 ? `M${BOX.x + BOX.width} ${replyFrom} H${x} V${y}` : '')
    confirmed.current!.setAttribute('visibility', sent === 1 ? 'visible' : 'hidden')
    caption.current!.textContent = liveCaption(progress, waits)
  }

  /** After a cut only the drive has anything in it, apart from what the restart has read back so far. */
  const drawOutage = (cut: Outage) => {
    const discarded = stage === FINISHED && !survived(cut)
    Array.from(inMemory.current!.children).forEach((cell) => cell.setAttribute('visibility', 'hidden'))
    Array.from(moving.current!.children).forEach((cell, index) => {
      cell.setAttribute('visibility', index < cut.kept && !discarded ? 'visible' : 'hidden')
      cell.setAttribute('transform', 'translate(0 0)')
    })
    yourRow.current!.setAttribute('visibility', stage >= ORDERS.length && survived(cut) ? 'visible' : 'hidden')
    reply.current!.setAttribute('visibility', 'hidden')
    trail.current!.setAttribute('d', '')
    confirmed.current!.setAttribute('visibility', cut.told ? 'visible' : 'hidden')
    caption.current!.textContent = stageCaption(cut, stage)
  }

  const draw = (progress: number) => (outage ? drawOutage(outage) : drawLive(progress))
  useProgress('promise', draw)
  useLayoutEffect(() => draw(progressOf('promise')))

  const reading = outage && stage > 0 && stage <= ORDERS.length ? stage - 1 : null
  const busy = outage !== null && stage < FINISHED
  const buttonLabel = !outage ? 'Pull the plug' : stage === 0 ? 'Power off' : stage < FINISHED ? 'Restarting' : 'Undo the power cut'

  return (
    <svg viewBox="0 0 480 640" className="fill" role="group" aria-label="Your order as a row of bytes in memory, copied down to a drive, with the reply going back to your screen. A power plug sits at the bottom.">
      <text x={LEFT} y={SCREEN.y + 31}>Your screen</text>
      <rect className="part" {...SCREEN} strokeDasharray="5 5" />
      <text x={SCREEN.x + SCREEN.width / 2} y={SCREEN.y + 31} textAnchor="middle">{outage ? 'No reply' : 'Waiting'}</text>
      <path className="part" d={`M${BOX.x + BOX.width} ${replyFrom} H${LANE} V${SCREEN.y + SCREEN.height}`} strokeDasharray="4 5" />
      <path ref={trail} className="click-line" strokeWidth="5" />
      <circle ref={reply} className="click-dot" r="12" />
      <g ref={confirmed}>
        <rect className="click-dot" {...SCREEN} />
        <text className="on-solid" x={SCREEN.x + SCREEN.width / 2} y={SCREEN.y + 31} textAnchor="middle">Confirmed</text>
      </g>

      <g opacity={outage && stage === 0 ? 0.35 : 1}>
        <Box y={76} height={182} name="Memory" />
        <text x={LEFT} y="140">Table</text>
      </g>
      {EARLIER.map((row, index) => (
        <Row key={row.id} row={row} x={128 + index * 90} y={118} width={84} className="solid" hidden={outage !== null && stage < index + 1} />
      ))}
      <g ref={yourRow}><Row row={YOURS} x={308} y={118} width={84} className="click-dot" /></g>
      <g ref={inMemory}>
        {Array.from(RECORD, (byte, index) => (
          <g key={index}><Byte byte={byte} index={index} top={MEMORY_LOG} className="click-line" text="click-text" /></g>
        ))}
      </g>

      <Box y={286} height={190} name={backup ? 'Data center drive: log' : 'Laptop drive: log'}>{backup && <Capacitors />}</Box>
      {EARLIER.map((row, index) => (
        <Row key={row.id} row={row} x={LEFT + 1 + index * 190} y={332} width={188} className="solid" />
      ))}
      {Array.from(RECORD, (_, index) => {
        const { x, y } = cellAt(index, DRIVE_LOG)
        return <rect key={index} className="hush" x={x + 1} y={y + 1} width={CELL.width - 2} height={CELL.height - 2} />
      })}
      <g ref={moving}>
        {Array.from(RECORD, (byte, index) => (
          <g key={index}><Byte byte={byte} index={index} top={DRIVE_LOG} className="click-dot" text="on-solid" /></g>
        ))}
      </g>
      {reading !== null && (
        <rect
          className="line" strokeWidth="5"
          {...(reading < EARLIER.length
            ? { x: LEFT - 3 + reading * 190, y: 328, width: 196, height: 40 }
            : { x: LEFT - 3, y: DRIVE_LOG - 3, width: COLUMNS * CELL.width + 6, height: 3 * CELL.height + 6 })}
        />
      )}

      <path className="part" d="M46 476 V500" strokeWidth="6" />
      <path className="part" d="M36 556 V536 M56 556 V536" strokeWidth="5" />
      <g className={outage && stage === 0 ? 'plug is-out' : 'plug'}><path className="solid" d="M26 516 Q26 502 46 502 Q66 502 66 516 V544 H26 Z" /></g>
      <text ref={caption} className="strong" x="84" y="530" />
      <foreignObject x="0" y="554" width="480" height="82">
        <button type="button" className="plug-button" onClick={busy ? undefined : onPress} aria-disabled={busy}>{buttonLabel}</button>
      </foreignObject>
    </svg>
  )
}

const verdict = (outage: Outage) => {
  const { kept, told, checksums } = outage
  if (wasLost(outage)) return 'Your screen says “confirmed”, and the order is gone. Older orders are intact. Remember this at the end.'
  if (survived(outage) && told) return 'Your screen says “confirmed”, and the order is still there.'
  if (survived(outage)) return 'The whole record had reached the drive, so your order is there, though nobody had told you yet.'
  if (kept === 0) return 'Your order had not reached the drive. You had not been told “confirmed”, so no promise was broken.'
  if (!checksums) return `Only ${kept} of ${RECORD.length} bytes arrived, too few to read. You had not been told “confirmed”, so no promise was broken.`
  return (
    <>
      Only {kept} of {RECORD.length} bytes arrived. The record’s checksum says <code>{hex(checksums.claimed)}</code> but its bytes add up
      to <code>{hex(checksums.actual)}</code>, so the database threw it away. You had not been told “confirmed”.
    </>
  )
}

const setting = (waits: boolean, backup: boolean) => {
  if (!waits) return 'You hear back right away, while your order is still only in memory.'
  const time = formatMs(backup ? FIGURES.flushDatacentreMs.value : FIGURES.flushConsumerMs.value)
  return backup
    ? `The wait is about ${time}. The capacitors on this drive hold enough energy to finish the write in a power cut, so it can answer early.`
    : `The wait is about ${time}. This drive has no backup power, so it must finish the write first.`
}

export const Promise = () => {
  const { settings: { flush: waits, drive }, change } = useClick()
  const [outage, setOutage] = useState<Outage | null>(null)
  const [stage, setStage] = useState(0)
  const backup = drive === 'datacentre'

  useEffect(() => {
    if (!outage || stage === FINISHED) return
    const timer = setTimeout(() => setStage(stage + 1), STAGE_MS[stage])
    return () => clearTimeout(timer)
  }, [outage, stage])

  const pull = () => {
    const next = cutPower(progressOf('promise'), waits)
    setOutage(next)
    setStage(0)
    // Without the wait, a cut before the reply breaks no promise, so the ending should not say it did.
    change({ plugPulled: waits || wasLost(next) })
  }

  const restore = (changes: Partial<{ flush: boolean; drive: 'datacentre' | 'consumer' }> = {}) => {
    setOutage(null)
    change({ ...changes, plugPulled: false })
  }

  return (
    <Chapter
      id="promise"
      ground="rack"
      title="A promise that survives a power cut"
      screens={4}
      body={
        <>
          <p>Memory forgets everything in a power cut, and Bangalore has plenty of those. So before the shop says “confirmed”, its database adds your order to a log on a drive. The table itself is saved later.</p>
          <p>Each record has a checksum, a number worked out from its bytes, so a half-written one gives itself away. This is a small log on the same principle as PostgreSQL’s, not PostgreSQL itself.</p>
        </>
      }
      controls={
        <>
          <Choice label="Wait for the drive before replying" value={waits} options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} onChange={(next) => restore({ flush: next })} />
          <Choice label="Drive" value={drive} options={[{ value: 'datacentre', label: 'Data center drive' }, { value: 'consumer', label: 'Laptop drive' }]} onChange={(next) => restore({ drive: next })} />
          <Result>{outage ? (stage === FINISHED ? verdict(outage) : stage === 0 ? 'The power is out. Only what reached the drive is left.' : 'The power is back. The database is reading its log again.') : setting(waits, backup)}</Result>
        </>
      }
    >
      <Scene waits={waits} backup={backup} outage={outage} stage={stage} onPress={() => (outage ? restore() : pull())} />
    </Chapter>
  )
}
