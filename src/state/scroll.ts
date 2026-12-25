import { useEffect, useRef, useState } from 'react'
import { CHAPTERS, phaseAt, type ChapterId } from '../engine/timeline'
import { useClick } from './store'

/** Scroll is time. This is the only place that turns one into the other. */

export interface Position {
  chapter: ChapterId | null
  /** 0 to 1 through the current chapter. */
  progress: number
  /** Simulated milliseconds since the contacts first touched. */
  time: number
}

type Listener = (position: Position) => void

const sections = new Map<ChapterId, HTMLElement>()
const listeners = new Set<Listener>()
let position: Position = { chapter: null, progress: 0, time: 0 }
let queued = false

const clamp = (value: number) => Math.min(1, Math.max(0, value))

export const progressOf = (id: ChapterId) => {
  const rect = sections.get(id)?.getBoundingClientRect()
  if (!rect) return 0
  return clamp(-rect.top / Math.max(1, rect.height - window.innerHeight))
}

const measure = (): Position => {
  const middle = window.innerHeight / 2
  const chapter = CHAPTERS.findLast((id) => (sections.get(id)?.getBoundingClientRect().top ?? Infinity) <= middle) ?? null
  if (!chapter) return { chapter: null, progress: 0, time: 0 }
  const progress = progressOf(chapter)
  const segment = useClick.getState().timeline.segments.find((s) => s.chapter === chapter)!
  return { chapter, progress, time: phaseAt(segment, progress).time }
}

const update = () => {
  queued = false
  position = measure()
  listeners.forEach((listener) => listener(position))
}

const schedule = () => {
  if (queued) return
  queued = true
  requestAnimationFrame(update)
}

window.addEventListener('scroll', schedule, { passive: true })
window.addEventListener('resize', schedule)
useClick.subscribe(schedule)

export const registerSection = (id: ChapterId, element: HTMLElement) => {
  sections.set(id, element)
  schedule()
  return () => void sections.delete(id)
}

/** Calls back on every frame that scroll moves, without re-rendering React. */
export const usePosition = (listener: Listener) => {
  const latest = useRef(listener)
  latest.current = listener
  // A control can change what the listener would draw without the page moving.
  useEffect(() => latest.current(position))
  useEffect(() => {
    const call: Listener = (next) => latest.current(next)
    listeners.add(call)
    return () => void listeners.delete(call)
  }, [])
}

/** The same, for one chapter's own 0 to 1, held still before it starts and after it ends. */
export const useProgress = (id: ChapterId, listener: (progress: number) => void) => {
  const drawn = useRef<number | null>(null)
  // Forget it after each render, before usePosition draws again.
  useEffect(() => { drawn.current = null })
  usePosition(() => {
    const progress = progressOf(id)
    if (progress === drawn.current) return
    drawn.current = progress
    listener(progress)
  })
}

export const useActiveChapter = () => {
  const [chapter, setChapter] = useState<ChapterId | null>(null)
  usePosition((next) => setChapter(next.chapter))
  return chapter
}
