import { useEffect, useRef } from 'react'
import { formatMs } from '../engine/format'
import { CHAPTERS } from '../engine/timeline'
import { useActiveChapter } from '../state/scroll'
import { useClick } from '../state/store'

export const Receipt = () => {
  const segments = useClick(({ timeline }) => timeline.segments)
  const active = useActiveChapter()
  const list = useRef<HTMLOListElement>(null)
  const reached = active ? CHAPTERS.indexOf(active) : -1
  const printed = segments.slice(0, reached + 1)
  const soFar = printed.reduce((sum, { duration }) => sum + duration, 0)

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [reached])

  return (
    <aside className="receipt" aria-label="Receipt for your time">
      <div className="paper">
        <p className="receipt-head">ONE CLICK<br />1 × LAMP</p>
        <ol ref={list}>
          {printed.map(({ chapter, item, duration }) => (
            <li key={chapter}>
              <a href={`#${chapter}`} aria-current={chapter === active ? 'step' : undefined}>
                <span>{item}</span>
                <span>{duration === 0 ? 'free' : formatMs(duration)}</span>
              </a>
            </li>
          ))}
        </ol>
        <p className="receipt-total"><span>{reached === CHAPTERS.length - 1 ? 'Total' : 'So far'}</span><span>{formatMs(soFar)}</span></p>
      </div>
    </aside>
  )
}
