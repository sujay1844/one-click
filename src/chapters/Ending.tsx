import { useEffect, useRef, useState } from 'react'
import { FIGURES } from '../engine/figures'
import { formatMs, slowed } from '../engine/format'
import type { Outcome, Timeline } from '../engine/timeline'
import { useClick } from '../state/store'
import { Action, Result } from '../ui/controls'
import { SourceLink } from '../ui/SourceLink'
import { useNearby } from '../ui/useNearby'
import { createLampScene, type LampScene } from './LampScene'
import './Ending.css'

const ENDINGS: Record<Outcome, { title: string; body: string }> = {
  confirmed: { title: 'It’s on', body: 'Your order is confirmed, once, and it would survive a power cut.' },
  'charged-twice': { title: 'It’s on. So is the other one', body: 'Your mouse clicked twice and the shop had no way to tell, so you bought two lamps.' },
  lost: { title: 'It went dark again', body: 'The shop said yes before your order was safe. Then the power went out, and now nobody remembers you bought a lamp.' },
}

const receiptText = ({ segments, total }: Timeline) => {
  const row = (item: string, ms: number) => `${item.padEnd(20, '.')}${formatMs(ms).padStart(9, '.')}`
  return ['ONE CLICK', '1 x LAMP', '', ...segments.map(({ item, duration }) => row(item, duration)), '', row('TOTAL', total)].join('\n')
}

export const Ending = () => {
  const { timeline, settings, reset } = useClick()
  const { segments, total, outcome } = timeline
  const canvas = useRef<HTMLCanvasElement>(null)
  const lamp = useRef<LampScene | null>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const nearby = useNearby(canvas)
  const [running, setRunning] = useState(false)
  const [copied, setCopied] = useState<boolean | null>(null)
  const lit = outcome === 'lost' ? 0 : 1
  const { title, body } = ENDINGS[outcome]

  useEffect(() => {
    if (!nearby) return
    const scene = createLampScene(canvas.current!, { lamps: outcome === 'charged-twice' ? 2 : 1 })
    if (!scene) return
    scene.light(lit)
    lamp.current = scene
    const observer = new ResizeObserver(scene.resize)
    observer.observe(canvas.current!)
    return () => { observer.disconnect(); scene.dispose(); lamp.current = null }
  }, [nearby, outcome, lit])

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const replay = () => {
    setRunning(true)
    lamp.current?.light(0)
    const began = performance.now()
    const tick = () => {
      const elapsed = Math.min(total, performance.now() - began)
      playhead.current!.style.transform = `scaleX(${elapsed / total})`
      if (elapsed < total) {
        frame.current = requestAnimationFrame(tick)
        return
      }
      lamp.current?.light(lit)
      setRunning(false)
    }
    frame.current = requestAnimationFrame(tick)
  }

  const copy = () => navigator.clipboard.writeText(receiptText(timeline)).then(() => setCopied(true), () => setCopied(false))
  const again = () => { reset(); scrollTo(0, 0) }

  return (
    <>
      <section id="ending" className={`ending ${lit && !running ? 'is-lit' : ''}`} aria-labelledby="ending-title">
        <canvas ref={canvas} role="img" aria-label={lit ? 'The lamp, now switched on in a dark room' : 'The lamp, switched off'} />
        <div className="ending-copy">
          <h2 id="ending-title">{title}</h2>
          <p>{body}</p>
          <p>All of that took <strong>{formatMs(total)}</strong>. Your finger was on the button for {formatMs(settings.holdMs)} of it. A million times slower, it would have lasted {slowed(total)}.</p>
          <div className="ending-actions">
            <Action onClick={replay} disabled={running}>Watch it at real speed</Action>
            <Action onClick={copy}>Copy your receipt</Action>
            <Action onClick={again}>Buy another</Action>
          </div>
          {copied !== null && <Result>{copied ? 'Copied.' : 'Your browser would not allow copying.'}</Result>}
        </div>
        <div className="to-scale" role="img" aria-label="Your whole click drawn to scale">
          <div className="to-scale-parts">
            {segments.filter(({ duration }) => duration > 0).map(({ chapter, item, duration }) => (
              <span key={chapter} style={{ width: `${(100 * duration) / total}%` }}>{duration / total > 0.09 && <i>{item}</i>}</span>
            ))}
          </div>
          <div className="to-scale-playhead" ref={playhead} />
        </div>
      </section>

      <section className="sources ground-shop" aria-labelledby="sources-title">
        <h2 id="sources-title">Where the numbers come from</h2>
        <p>Your click is a plausible one, not a measured one. We timed your finger. Everything else comes from the sources below, or is a guess we have marked as one.</p>
        <p>We left some things out. A real shop would also wait for your UPI PIN, which takes longer than all of this, and would talk to more machines on the way.</p>
        <dl>
          {Object.values(FIGURES).map(({ what, value, unit, source, assumption }) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{unit === 'ms' ? formatMs(value) : `${value}${unit}`}</dd>
              <dd>{source ? <a href={source.url}>{source.title}</a> : <>Our assumption. {assumption}</>}</dd>
            </div>
          ))}
        </dl>
        <footer><SourceLink /></footer>
      </section>
    </>
  )
}
