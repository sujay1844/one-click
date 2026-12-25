import { useEffect, useMemo, useRef, useState } from 'react'
import {
  bytesToLevels, checkBytes, leak, LEVEL_BITS, levelsToBytes, program, readLevels, repair, THRESHOLDS,
} from '../engine/flash'
import type { Settings } from '../engine/timeline'
import { useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Action, Choice, Result, Slider } from '../ui/controls'
import { createElectronsScene, type ElectronsScene } from './ElectronsScene'
import './Electrons.css'

const ORDER = 'Lamp, $48'
const SEED = 2842
const FOCUS = 7
const PROGRAMMING = { from: 0.68, to: 0.94 }
/** The share of each pulse spent adding charge. The rest is spent checking. */
const PULSING = 0.6
const LEAK_MS = 450

const bytes = new TextEncoder().encode(ORDER)
const orderLevels = bytesToLevels(bytes)
const checkLevels = bytesToLevels(checkBytes(bytes))
const { history, stoppedAt } = program([...orderLevels, ...checkLevels], SEED)
const pulses = history.length - 1
const full = history[pulses]
const ORDER_CELLS = orderLevels.length
const CHART_TOP = 7.5

const PARTS = [
  { name: 'Channel', radius: 0.17, angle: 2.4, x: 0.05, y: 0.11 },
  { name: 'Thin insulator', radius: 0.216, angle: 0.75, x: 0.95, y: 0.11 },
  { name: 'Trap', radius: 0.27, angle: -0.6, x: 0.95, y: 0.8 },
]

const printable = (byte: number) => (byte > 32 && byte < 127 ? String.fromCharCode(byte) : byte === 32 ? '\u00a0' : '·')

/** The charge in every cell partway through a pulse. */
const chargesAt = (position: number) => {
  const pulse = Math.min(pulses - 1, Math.floor(position))
  const added = Math.min(1, (position - pulse) / PULSING)
  return history[pulse].map((charge, cell) => charge + (history[pulse + 1][cell] - charge) * added)
}

const captionFor = (progress: number, position: number, charges: number[]) => {
  if (progress < 0.2) return '321 layers of cells, built as three stacks.'
  if (progress < 0.36) return 'Your order goes in one row of one layer.'
  if (progress < 0.54) return 'Channels run down through every layer. Each crossing is a cell.'
  if (progress < PROGRAMMING.from) return 'A cell holds one of eight levels of charge. That is three bits.'
  if (position < pulses) {
    const pulse = Math.floor(position) + 1
    if (position % 1 < PULSING) return `Pulse ${pulse}: push in a little more charge.`
    const passed = stoppedAt.slice(0, ORDER_CELLS).filter((stopped) => stopped <= pulse).length
    return `Check ${pulse}: ${passed} of ${ORDER_CELLS} cells have enough.`
  }
  const [level] = readLevels([charges[FOCUS]])
  return level === orderLevels[FOCUS]
    ? `This cell is at level ${level}, which means ${LEVEL_BITS[level]}.`
    : `This cell slipped to level ${level}: ${LEVEL_BITS[level]}, not ${LEVEL_BITS[orderLevels[FOCUS]]}.`
}

const CHECKED_BYTES = checkBytes(bytes).length

const readBack = (charges: number[]) => {
  const levels = readLevels(charges)
  const raw = levelsToBytes(levels.slice(0, ORDER_CELLS))
  const fixed = repair(raw, levelsToBytes(levels.slice(ORDER_CELLS)).slice(0, CHECKED_BYTES))
  return { levels, raw, fixed: fixed.bytes, slipped: orderLevels.filter((level, i) => level !== levels[i]).length }
}

const Letters = ({ read }: { read: Uint8Array }) => (
  <>{Array.from(read, (byte, i) => <span key={i} className={byte === bytes[i] ? 'is-yours' : 'is-wrong'}>{printable(byte)}</span>)}</>
)

const Story = ({ flush, drive, plugPulled }: Settings) => {
  if (plugPulled && !flush) {
    return (
      <>
        <p>The plug was pulled while your order was only in memory. By the time the drive could have written it down, there was nothing left to write.</p>
        <p>This is where it would have gone: a ring that traps electrons and holds them with the power off. It is still empty.</p>
      </>
    )
  }
  return (
    <>
      {!flush && <p>The shop said “confirmed” without asking the drive to save anything. Your order got here anyway, a little later. A power cut in between would have erased it.</p>}
      {flush && drive === 'consumer' && <p>The reply is still waiting for this. A laptop drive has no backup power, so the shop can’t say “confirmed” until your order is in the flash itself. That wait is on your receipt, under “Making a promise”.</p>}
      {flush && drive === 'datacentre' && <p>The “confirmed” reply has already left. A data center drive promises from its own memory, with power stored in capacitors to finish {plugPulled ? 'even though you pulled the plug' : 'if the plug is pulled'}. So this step, about a millisecond, is not on your bill.</p>}
      <p>Now the drive writes your order down. About 15 volts or more on one layer pulls electrons through an insulator so thin that some slip across. That is called tunneling. They stay trapped with the power off.</p>
    </>
  )
}

export const Electrons = () => {
  const settings = useClick((state) => state.settings)
  const lost = settings.plugPulled && !settings.flush
  const [leaked, setLeaked] = useState(0)
  const [repairing, setRepairing] = useState(false)
  const [rewritten, setRewritten] = useState(false)
  const holder = useRef<HTMLDivElement>(null)
  const scene = useRef<ElectronsScene>(null)
  const panel = useRef<HTMLDivElement>(null)
  const caption = useRef<HTMLParagraphElement>(null)
  const parts = useRef<HTMLDivElement>(null)
  const bars = useRef<HTMLDivElement>(null)
  const letters = useRef<HTMLDivElement>(null)
  const redraw = useRef(() => {})
  /** How much of the picture the chart hides, from 0 to 1. */
  const covered = useRef(0)
  const leaking = useRef({ amount: 0, stir: 0 })

  const read = useMemo(() => readBack(leak(full, leaked / 100, SEED + 1)), [leaked])
  const beyondRepair = read.fixed.some((byte, i) => byte !== bytes[i])
  const shown = repairing ? read.fixed : read.raw

  const draw = (progress: number) => {
    const position = Math.min(1, Math.max(0, (progress - PROGRAMMING.from) / (PROGRAMMING.to - PROGRAMMING.from))) * pulses
    const charges = leak(chargesAt(position), leaking.current.amount / 100, SEED + 1).slice(0, ORDER_CELLS)
    const pushing = Math.sin(Math.PI * Math.min(1, (position % 1) / PULSING))
    scene.current?.draw({ progress, charges: lost ? null : charges, covered: lost ? 0 : covered.current, stir: Math.max(pushing, leaking.current.stir) })

    const inCell = progress > 0.64
    parts.current!.style.height = `${lost ? 100 : (1 - covered.current) * 100}%`
    panel.current!.classList.toggle('is-open', (inCell || !scene.current) && !lost)
    panel.current!.classList.toggle('is-alone', !scene.current)
    caption.current!.textContent = lost && progress >= 0.2 ? 'No charge was ever added here.' : captionFor(progress, position, charges)
    parts.current!.classList.toggle('is-shown', inCell && scene.current !== null)
    const levels = readLevels(charges)
    ;[...bars.current!.children].forEach((bar, i) => {
      const fill = bar.firstElementChild as HTMLElement
      fill.style.transform = `scaleY(${charges[i] / CHART_TOP})`
      fill.classList.toggle('is-wrong', position === pulses && levels[i] !== orderLevels[i])
    })
    const soFar = levelsToBytes(levels)
    ;[...letters.current!.children].forEach((letter, i) => {
      letter.textContent = printable(soFar[i])
      letter.className = soFar[i] === bytes[i] ? 'is-yours' : position === pulses ? 'is-wrong' : ''
    })
    if (!inCell || !scene.current) return
    const { clientWidth, clientHeight } = parts.current!
    PARTS.forEach(({ radius, angle, x, y }, i) => {
      const line = parts.current!.querySelectorAll('line')[i]
      const point = scene.current!.locate(radius, angle)
      Object.entries({ x1: point.x, y1: point.y, x2: x * clientWidth + (x < 0.5 ? 20 : -20), y2: y * clientHeight }).forEach(([name, value]) => line.setAttribute(name, value.toFixed(1)))
    })
  }

  const progress = useRef(0)
  redraw.current = () => draw(progress.current)
  useProgress('electrons', (next) => {
    if (next === progress.current) return
    progress.current = next
    draw(next)
  })
  useEffect(() => redraw.current(), [lost])

  useEffect(() => {
    const { amount } = leaking.current
    const began = performance.now()
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : LEAK_MS
    let frame = 0
    const step = () => {
      const through = duration ? Math.min(1, (performance.now() - began) / duration) : 1
      leaking.current = { amount: amount + (leaked - amount) * through, stir: through < 1 ? Math.sin(Math.PI * through) : 0 }
      redraw.current()
      if (through < 1) frame = requestAnimationFrame(step)
    }
    if (amount !== leaked) step()
    return () => cancelAnimationFrame(frame)
  }, [leaked])

  useEffect(() => {
    let resizer: ResizeObserver | null = null
    const close = () => {
      resizer?.disconnect()
      scene.current?.dispose()
      scene.current = null
      holder.current?.replaceChildren()
    }
    const fit = () => {
      panel.current!.classList.add('is-open')
      covered.current = panel.current!.offsetHeight / holder.current!.clientHeight
      scene.current?.resize()
      redraw.current()
    }
    const open = () => {
      const canvas = document.createElement('canvas')
      holder.current!.append(canvas)
      scene.current = createElectronsScene(canvas, FOCUS)
      redraw.current()
      if (!scene.current) return
      resizer = new ResizeObserver(fit)
      resizer.observe(canvas)
    }
    const watcher = new IntersectionObserver(([{ isIntersecting }]) => {
      if (isIntersecting === holder.current!.hasChildNodes()) return
      if (isIntersecting) open()
      else close()
    }, { rootMargin: '100% 0px' })
    watcher.observe(document.getElementById('electrons')!)
    return () => { watcher.disconnect(); close() }
  }, [])

  const age = (value: number) => {
    setLeaked(value)
    setRewritten(false)
  }
  const rewrite = () => {
    setLeaked(0)
    setRewritten(true)
  }

  const verdict = () => {
    if (rewritten) return 'The drive read your order, fixed any wrong bits, and wrote it into fresh cells.'
    if (read.slipped === 0) return 'Every cell still reads the right level.'
    const cells = read.slipped === 1 ? 'One cell has slipped to a lower level.' : `${read.slipped} cells have slipped to lower levels.`
    if (beyondRepair) return `${cells} That is more than the spare bits can repair.`
    return repairing ? `${cells} The spare bits show which bits are wrong, so the drive can fix them.` : `${cells} The drive also stored spare bits to repair this.`
  }

  return (
    <Chapter
      id="electrons"
      ground="silicon"
      title={lost ? 'Your order never got this far' : 'Your order is trapped electrons'}
      screens={6}
      body={<Story {...settings} />}
      controls={!lost && (
        <>
          <Slider label="Let charge leak out" value={leaked} min={0} max={30} reading={`${leaked}% gone`} onChange={age} />
          <p className="flash-read"><span className="flash-said">Your order now reads</span><output aria-label={Array.from(shown, printable).join('')}><Letters read={shown} /></output></p>
          <Choice label="Spare bits" value={repairing} options={[{ value: false, label: 'Ignored' }, { value: true, label: 'Used to repair' }]} onChange={setRepairing} />
          <Result>{verdict()}</Result>
          <Action onClick={rewrite} disabled={leaked === 0 || beyondRepair}>Rewrite it in fresh cells</Action>
        </>
      )}
    >
      <div
        ref={holder}
        className="flash-canvas"
        role="img"
        aria-label={lost
          ? 'A block of flash memory 321 layers high. The cells your order would have used are empty.'
          : 'A block of flash memory 321 layers high, drilled through by vertical channels. It opens at one layer to show a single cell, where a ring of trapped electrons holds part of your order.'}
      />
      <div ref={parts} className="flash-parts" aria-hidden="true">
        <svg>{PARTS.map(({ name }) => <line key={name} className="line" />)}</svg>
        {PARTS.map(({ name, x, y }) => <span key={name} className={x > 0.5 ? 'is-right' : ''} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>{name}</span>)}
        <span style={{ left: '5%', top: '51%' }}>Layer</span>
      </div>
      <div ref={panel} className="flash-panel">
        <p ref={caption} className="flash-caption" />
        <div className="flash-chart" role="img" aria-label={`The charge in the ${ORDER_CELLS} cells holding your order, against the seven thresholds the drive reads them with`}>
          <div className="flash-lines">{THRESHOLDS.map((threshold) => <i key={threshold} style={{ bottom: `${(threshold / CHART_TOP) * 100}%` }} />)}</div>
          <div ref={bars} className="flash-bars">{orderLevels.map((_, i) => <i key={i} className={i === FOCUS ? 'is-focus' : ''}><b /></i>)}</div>
          <div ref={letters} className="flash-letters">{ORDER.split('').map((_, i) => <span key={i} />)}</div>
        </div>
        <p className="flash-note"><span>Each line separates two levels. </span>Each dot stands for many electrons.</p>
      </div>
    </Chapter>
  )
}
