import { useMemo, useRef, useState } from 'react'
import { bounce, countPresses, type Edge } from '../engine/bounce'
import { FIGURES } from '../engine/figures'
import { phaseAt } from '../engine/timeline'
import { useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Choice, Result, Slider } from '../ui/controls'

const SETTLE = FIGURES.bounceMs.value * 1000
const WINDOW = SETTLE * 1.35
const TRACE = { left: 20, right: 460, high: 480, low: 580 }
const REST = 178
const CONTACT = 250

const traceX = (at: number) => TRACE.left + (at / WINDOW) * (TRACE.right - TRACE.left)

const tracePath = (edges: Edge[]) =>
  edges.reduce(
    (path, { at, closed }) => `${path} H${traceX(at).toFixed(1)} V${closed ? TRACE.high : TRACE.low}`,
    `M${TRACE.left - 20} ${TRACE.low} H${TRACE.left}`,
  ) + ` H${TRACE.right}`

/** Height of the blade tip: resting on the contact when closed, hopping in an arc when open. */
const tipAt = (edges: Edge[], at: number) => {
  const index = edges.findLastIndex((edge) => edge.at <= at)
  if (index < 0) return REST
  const edge = edges[index]
  const next = edges[index + 1]
  if (edge.closed || !next) return CONTACT
  const through = (at - edge.at) / (next.at - edge.at)
  return CONTACT - Math.min(34, (next.at - edge.at) * 0.16) * 4 * through * (1 - through)
}

export const Switch = () => {
  const { settings, timeline, change } = useClick()
  const [lockout, setLockout] = useState(2000)
  const edges = useMemo(() => bounce(11, SETTLE), [])
  const presses = countPresses(edges, lockout)
  const blade = useRef<SVGPathElement>(null)
  const tip = useRef<SVGCircleElement>(null)
  const plunger = useRef<SVGGElement>(null)
  const reveal = useRef<SVGRectElement>(null)
  const current = useRef<SVGPathElement>(null)

  useProgress('switch', (progress) => {
    const { name, within } = phaseAt(timeline.segments[0], progress)
    // The first tenth is the finger arriving, before the metal has touched.
    const approach = name === 'bounce' ? Math.min(1, within / 0.1) : 1
    const at = name === 'bounce' ? ((within - 0.1) / 0.9) * WINDOW : WINDOW
    const released = name === 'report'
    const y = released ? REST : approach < 1 ? REST + (CONTACT - REST) * approach ** 2 : tipAt(edges, at)
    const press = released ? 0 : 26 * approach
    blade.current!.setAttribute('d', `M60 ${REST} C170 ${REST + press * 0.7} 270 ${y - 12} 412 ${y}`)
    tip.current!.setAttribute('cy', String(y))
    plunger.current!.setAttribute('transform', `translate(0 ${press})`)
    reveal.current!.setAttribute('width', String(Math.max(0, traceX(at) - TRACE.left + 20)))
    current.current!.style.opacity = y === CONTACT ? '1' : '0'
  })

  const setFilter = (value: number) => {
    setLockout(value)
    change({ doubleClick: countPresses(edges, value) > 1 })
  }

  return (
    <Chapter
      id="switch"
      ground="mouse"
      title="Metal hits metal, and bounces"
      screens={4}
      body={
        <>
          <p>Under the mouse button is a strip of springy metal. Your finger pushes it onto a contact, and it bounces, opening and closing the circuit several times before it settles.</p>
          <p>So the mouse has to ignore the extra touches. If a worn switch bounces for longer than it allows, one press becomes two.</p>
          <p>The mouse never says “click”. It says <code>01 00 00</code> for button down and <code>00 00 00</code> for button up. Only when you let go does the browser call it a click.</p>
        </>
      }
      controls={
        <>
          <Slider label="Ignore bounces for" value={lockout} min={0} max={3000} step={50} reading={`${(lockout / 1000).toFixed(2)} ms`} onChange={setFilter} />
          <Result>{presses === 1 ? 'The computer sees one press.' : `The computer sees ${presses} presses. Remember this when you reach the checkout.`}</Result>
          <Choice
            label="How often the computer asks the mouse for news"
            value={settings.pollingHz}
            options={[{ value: 125, label: '125 times a second' }, { value: 1000, label: '1,000 times a second' }]}
            onChange={(pollingHz) => change({ pollingHz })}
          />
        </>
      }
    >
      <svg viewBox="0 0 480 640" className="fill" role="img" aria-label="A cutaway mouse switch above a trace of its voltage, which flickers several times before staying on">
        <path className="part" d="M10 122 H188 V96 H288 V122 H470 V368 H10 Z" />
        <g ref={plunger}>
          <path className="solid" d="M200 20 H276 V158 Q238 182 200 158 Z" />
        </g>
        <path className="solid" d="M26 158 H70 V410 H50 V204 H26 Z" />
        <path className="solid" d="M382 268 H442 V288 H422 V410 H402 V288 H382 Z" />
        <circle className="solid" cx="412" cy="266" r="11" />
        <path ref={current} className="click-line" d={`M60 410 V${REST} M412 268 V410`} strokeWidth="7" />
        <path ref={blade} className="line" strokeWidth="9" />
        <circle ref={tip} className="click-dot" cx="412" r="14" />
        <rect className="solid" x="0" y="432" width="480" height="200" />
        <text className="on-solid" x={TRACE.left} y="462">Voltage</text>
        <text className="on-solid" x={TRACE.left} y="616">First touch</text>
        <text className="on-solid" x={TRACE.right} y="616" textAnchor="end">{(WINDOW / 1000).toFixed(1)} ms</text>
        <clipPath id="switch-reveal"><rect ref={reveal} x={TRACE.left - 20} y="460" height="140" width="0" /></clipPath>
        <rect className="hush on-scope" x={traceX(0)} y={TRACE.high - 8} width={Math.min(TRACE.right, traceX(lockout)) - traceX(0)} height={TRACE.low - TRACE.high + 16} />
        <path className="click-line" d={tracePath(edges)} strokeWidth="4" clipPath="url(#switch-reveal)" />
      </svg>
    </Chapter>
  )
}
