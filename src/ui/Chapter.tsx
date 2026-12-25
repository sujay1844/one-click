import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { slowed } from '../engine/format'
import type { ChapterId } from '../engine/timeline'
import { registerSection } from '../state/scroll'
import { useClick } from '../state/store'

export type Ground = 'mouse' | 'browser' | 'sea' | 'rack' | 'silicon' | 'shop'

interface Props {
  id: ChapterId
  ground: Ground
  title: string
  body: ReactNode
  controls?: ReactNode
  /** Height in screens. More screens means time moves more slowly here. */
  screens?: number
  children: ReactNode
}

/** Slower chapters get wider titles: 62% to 125% of normal width, on a log scale from 100 ms to 1 µs. */
const titleWidth = (ms: number) => {
  const slowness = (2 - Math.log10(Math.max(ms, 0.001))) / 5
  return Math.round(62 + 63 * Math.min(1, Math.max(0, slowness)))
}

export const Chapter = ({ id, ground, title, body, controls, screens = 3, children }: Props) => {
  const section = useRef<HTMLElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const duration = useClick(({ timeline }) => timeline.segments.find((s) => s.chapter === id)!.duration)
  useEffect(() => registerSection(id, section.current!), [id])
  useEffect(() => {
    const observer = new ResizeObserver(() => section.current!.style.setProperty('--copy-height', `${copy.current!.offsetHeight}px`))
    observer.observe(copy.current!)
    return () => observer.disconnect()
  }, [])

  return (
    <section
      ref={section}
      id={id}
      className={`chapter ground-${ground}`}
      style={{ '--screens': screens, '--title-width': `${titleWidth(duration)}%` } as CSSProperties}
      aria-labelledby={`${id}-title`}
    >
      <div className="stage">
        <div className="scene">{children}</div>
        <div className="copy" ref={copy}>
          <h2 id={`${id}-title`}>{title}</h2>
          <div className="body">{body}</div>
          {controls && <div className="controls">{controls}</div>}
          {duration > 0 && <p className="slowed">A million times slower, this part would last {slowed(duration)}.</p>}
        </div>
      </div>
    </section>
  )
}
