import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { buyInTurn, buyTogether, openShop, type Move, type Reply } from '../engine/checkout'
import { createRandom } from '../engine/random'
import { progressOf, useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Action, Choice, Result } from '../ui/controls'
import './Once.css'

type Keys = 'none' | 'click' | 'purchase'

const YOU = 'You'
const THEM = 'Them'
const MOST_CLICKS = 3
const DESK = { top: 66, row: 58, from: 24, to: 330 }
const RACE = { top: 340, row: 46, end: 584, you: 60, stock: 240, them: 420, reach: 42 }
const RIVALS = [YOU, THEM].map((buyer) => ({ buyer, idempotencyKey: buyer }))

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const deskY = (index: number) => DESK.top + index * DESK.row
const raceY = (index: number) => RACE.top + index * RACE.row

const keyFor = (keys: Keys, click: number) =>
  Math.floor(createRandom(keys === 'click' ? click + 1 : 1)() * 0x10000).toString(16).padStart(4, '0')

const orderOf = (reply: Reply) => (reply.status === 'sold-out' ? 0 : reply.orderId)

/** Scroll plays the drawing until the reader changes something. From then on each change plays by itself. */
const usePlayback = (from: number, to: number, length: number, draw: (at: number) => void) => {
  const [take, setTake] = useState<{ start: number } | null>(null)
  const scrolled = () => clamp((progressOf('once') - from) / (to - from)) * length

  useProgress('once', () => take ?? draw(scrolled()))
  useEffect(() => {
    if (!take) return draw(scrolled())
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(length)
    const began = performance.now()
    let frame = 0
    const play = () => {
      const at = Math.min(length, take.start + (performance.now() - began) / 450)
      draw(at)
      if (at < length) frame = requestAnimationFrame(play)
    }
    play()
    return () => cancelAnimationFrame(frame)
  }, [take, length])
  return (start: number) => setTake({ start })
}

const Desk = ({ labels, replies, lines, boxes }: {
  labels: string[]
  replies: Reply[]
  lines: RefObject<(SVGGElement | null)[]>
  boxes: RefObject<(SVGGElement | null)[]>
}) => (
  <g>
    <text x="10" y="24">Your clicks</text>
    <text x="470" y="24" textAnchor="end">Your orders</text>
    {replies.map((reply, index) => {
      const y = deskY(index)
      const landing = deskY(orderOf(reply) - 1)
      return (
        <g key={index} ref={(group) => { lines.current[index] = group }}>
          <path className="click-line" pathLength="1" strokeDasharray="1" strokeWidth="4" d={`M${DESK.from} ${y}H230L${DESK.to} ${landing}`} />
          <circle className="click-dot" cx={DESK.from} cy={y} r="11" />
          <text x="48" y={y - 10}>{labels[index]}</text>
        </g>
      )
    })}
    {replies.map((reply, index) => reply.status === 'created' && (
      <g key={index} ref={(group) => { boxes.current[index] = group }}>
        <rect className="solid" x={DESK.to} y={deskY(reply.orderId - 1) - 20} width="140" height="40" />
        <text className="on-solid" x={DESK.to + 70} y={deskY(reply.orderId - 1) + 6} textAnchor="middle">Order {reply.orderId}</text>
      </g>
    ))}
  </g>
)

const SAID: Record<Move['does'], (stock: number) => string> = {
  reads: (stock) => `reads ${stock}`,
  writes: (stock) => `writes ${stock}`,
  waits: () => 'waits',
  leaves: () => 'gives up',
}

const RaceMove = ({ move, index }: { move: Move; index: number }) => {
  const yours = move.buyer === YOU
  const y = raceY(index)
  const lane = yours ? RACE.you : RACE.them
  const edge = RACE.stock + (yours ? -RACE.reach : RACE.reach)
  const touches = move.does === 'reads' || move.does === 'writes'
  return (
    <>
      {touches && <path className={yours ? 'click-line' : 'once-other'} strokeWidth="4" d={`M${lane} ${y}H${edge}`} />}
      {yours
        ? <circle className="click-dot" cx={lane} cy={y} r="9" />
        : <rect className={touches ? 'solid' : 'face'} x={lane - 8} y={y - 8} width="16" height="16" />}
      <text x={(lane + edge) / 2} y={touches ? y - 8 : y + 6} textAnchor="middle">{SAID[move.does](move.stock)}</text>
      {move.does !== 'leaves' && <text className="once-number" x={RACE.stock} y={y + 6} textAnchor="middle">{touches ? move.stock : 'locked'}</text>}
    </>
  )
}

const Ending = ({ reply, x }: { reply: Reply; x: number }) => {
  const sold = reply.status !== 'sold-out'
  return (
    <>
      <rect className={sold ? 'solid' : 'face'} x={x - 56} y={RACE.end} width="112" height="40" />
      <text className={sold ? 'on-solid' : 'once-number'} x={x} y={RACE.end + 26} textAnchor="middle">{sold ? 'Ordered' : 'Sold out'}</text>
    </>
  )
}

const deskResult = (keys: Keys, clicks: number, orders: number, bounced: boolean) => {
  if (clicks === 1) return 'One click, one order.'
  const start = `${bounced ? 'Your mouse switch bounced. ' : ''}${clicks} clicks,`
  if (keys === 'purchase') return `${start} 1 key, 1 order.`
  if (keys === 'click') return `${start} ${clicks} keys, ${orders} orders. The key has to name the purchase, not the click.`
  return `${start} no key, ${orders} orders. You pay for each one.`
}

export const Once = () => {
  const { settings, change } = useClick()
  const [perClick, setPerClick] = useState(false)
  const [more, setMore] = useState(0)
  const [pressed, setPressed] = useState(false)
  const [lockRow, setLockRow] = useState(false)
  const lines = useRef<(SVGGElement | null)[]>([])
  const boxes = useRef<(SVGGElement | null)[]>([])
  const moves = useRef<(SVGGElement | null)[]>([])

  const keys: Keys = settings.useKeys ? 'purchase' : perClick ? 'click' : 'none'
  const clicks = settings.doubleClick ? 2 + more : 1
  const requests = Array.from({ length: clicks }, (_, click) => ({ buyer: YOU, idempotencyKey: keyFor(keys, click) }))
  const { shop, replies } = buyInTurn(openShop(MOST_CLICKS), requests, keys !== 'none')
  const orders = shop.orders.length
  const race = useMemo(() => buyTogether(openShop(1), RIVALS, lockRow), [lockRow])

  const playDesk = usePlayback(0.05, 0.42, clicks, (at) => {
    replies.forEach((_, index) => {
      const sent = clamp(at - index)
      const line = lines.current[index]!
      line.style.opacity = sent > 0 ? '1' : '0'
      line.querySelector('path')!.setAttribute('stroke-dashoffset', String(1 - sent))
      if (boxes.current[index]) boxes.current[index].style.opacity = sent === 1 ? '1' : '0'
    })
  })
  const playRace = usePlayback(0.45, 0.95, race.moves.length + 1, (at) => {
    moves.current.forEach((move, index) => {
      if (move) move.style.opacity = String(clamp((at - index) * 3))
    })
  })

  const press = () => {
    setPressed(true)
    setMore(settings.doubleClick ? more + 1 : 0)
    change({ doubleClick: true })
    playDesk(clicks)
  }
  const startOver = () => {
    setPressed(false)
    setMore(0)
    change({ doubleClick: false })
    playDesk(0)
  }
  const pickKeys = (next: Keys) => {
    setPerClick(next === 'click')
    change({ useKeys: next === 'purchase' })
    playDesk(0)
  }
  const pickLock = (next: boolean) => {
    setLockRow(next)
    playRace(0)
  }

  return (
    <Chapter
      id="once"
      ground="rack"
      title="One lamp, exactly once"
      body={
        <>
          <p>A double click, or a retry after a lost reply, can order two lamps. So the page gives each purchase a key, and the shop makes one order per key.</p>
          <p>Someone in Koramangala may want the last lamp too, and you can both read 1 before either writes 0. Locking the row makes the second buyer wait. So does an update that only runs if stock is above zero.</p>
        </>
      }
      controls={
        <>
          <Choice
            label="Each click carries"
            value={keys}
            options={[{ value: 'none', label: 'No key' }, { value: 'click', label: 'A new key' }, { value: 'purchase', label: 'The same key' }]}
            onChange={pickKeys}
          />
          <div className="once-actions">
            <Action onClick={press} disabled={clicks >= MOST_CLICKS}>Press Buy again</Action>
            {clicks > 1 && <Action onClick={startOver}>Start over</Action>}
          </div>
          <Result>{deskResult(keys, clicks, orders, clicks > 1 && !pressed)}</Result>
          <Choice
            label="To sell the last lamp"
            value={lockRow}
            options={[{ value: false, label: 'Read, then write' }, { value: true, label: 'Lock, read, write' }]}
            onChange={pickLock}
          />
          <Result>{lockRow ? 'The second buyer waits, then finds none left.' : 'Both buyers get an order. There is one lamp.'}</Result>
        </>
      }
    >
      <svg viewBox="0 0 480 640" className="fill" role="img" aria-label={`Above, ${clicks} of your clicks become ${orders} orders. Below, you and someone else try to buy the last lamp, and ${race.shop.orders.length} of you get an order.`}>
        <Desk labels={requests.map(({ idempotencyKey }) => (keys === 'none' ? 'no key' : `key ${idempotencyKey}`))} replies={replies} lines={lines} boxes={boxes} />
        <path className="part" d="M10 236H470" />
        <text x={RACE.you} y="276" textAnchor="middle">{YOU}</text>
        <text x={RACE.stock} y="276" textAnchor="middle">Lamps left</text>
        <text x={RACE.them} y="276" textAnchor="middle">{THEM}</text>
        <path className="part" d={`M${RACE.you} 292V${RACE.end}M${RACE.them} 292V${RACE.end}`} />
        <rect className="part" x={RACE.stock - RACE.reach} y="292" width={2 * RACE.reach} height="268" />
        {race.moves.map((move, index) => (
          <g key={`${lockRow} ${index}`} ref={(group) => { moves.current[index] = group }}>
            {lockRow && index === 0 && <rect className="hush" x={RACE.stock - RACE.reach} y={RACE.top - 20} width={2 * RACE.reach} height={2 * RACE.row + 40} />}
            <RaceMove move={move} index={index} />
          </g>
        ))}
        <g key={`${lockRow} ending`} ref={(group) => { moves.current[race.moves.length] = group }}>
          <Ending reply={race.replies[0]} x={RACE.you} />
          <Ending reply={race.replies[1]} x={RACE.them} />
          <text className="once-number" x={RACE.stock} y={RACE.end + 26} textAnchor="middle">1 lamp, {race.shop.orders.length === 1 ? '1 order' : `${race.shop.orders.length} orders`}</text>
        </g>
      </svg>
    </Chapter>
  )
}
