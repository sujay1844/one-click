import { useEffect, useRef } from 'react'
import { phaseAt } from '../engine/timeline'
import { progressOf, useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Choice, Result } from '../ui/controls'
import { useNearby } from '../ui/useNearby'
import { drawGlobe } from './Globe'
import { createPixelScene } from './PixelScene'
import './Light.css'

const CLOSEST = 56
const ease = (t: number) => t * t * (3 - 2 * t)
const zoomTo = (t: number) => CLOSEST ** ease(Math.min(1, Math.max(0, t)))

export const Light = () => {
  const { settings: { home, server, refreshHz }, timeline, change } = useClick()
  const segment = timeline.segments.find(({ chapter }) => chapter === 'light')!
  const frame = useRef<HTMLDivElement>(null)
  const globe = useRef<HTMLCanvasElement>(null)
  const screen = useRef<HTMLCanvasElement>(null)
  const pixels = useRef<ReturnType<typeof createPixelScene> | null>(null)
  const nearby = useNearby(frame)

  const draw = (progress: number) => {
    const { name, within } = phaseAt(segment, progress)
    frame.current!.dataset.phase = name
    if (name === 'travel') drawGlobe(globe.current!, server, home, within)
    if (name === 'render') pixels.current?.show(zoomTo(within * 1.3), 0)
    if (name === 'display') pixels.current?.show(zoomTo((1 - within) * 1.9), within / 0.45)
  }

  useProgress('light', draw)
  useEffect(() => {
    if (!nearby) return
    const scene = createPixelScene(screen.current!)
    if (!scene) return
    pixels.current = scene
    draw(progressOf('light'))
    const observer = new ResizeObserver(() => { scene.resize(); draw(progressOf('light')) })
    observer.observe(screen.current!)
    return () => {
      observer.disconnect()
      scene.dispose()
      pixels.current = null
    }
  }, [nearby])

  return (
    <Chapter
      id="light"
      ground="shop"
      title="One row at a time, the picture changes"
      screens={6}
      body={
        <>
          <p>The reply crosses the same glass, and your browser redraws the page in memory. Nothing you can see has changed yet.</p>
          <p>Your screen catches up on its next refresh. It works from top to bottom, setting a red, a green and a blue light in every pixel.</p>
        </>
      }
      controls={
        <>
          <Choice
            label="Your screen refreshes"
            value={refreshHz}
            options={[{ value: 60, label: '60 times a second' }, { value: 120, label: '120 times' }]}
            onChange={(value) => change({ refreshHz: value })}
          />
          <Result>{refreshHz === 60 ? 'From drawing to light takes about 35 ms, longer than your shop’s whole data center needed.' : 'From drawing to light takes about 19 ms.'}</Result>
        </>
      }
    >
      <div className="light" ref={frame} data-phase="travel">
        <canvas ref={globe} role="img" aria-label={`The reply traveling from ${server.name} to ${home.name}`} />
        <canvas ref={screen} role="img" aria-label="Your screen close up: rows of red, green and blue stripes changing from the dark lamp to the lit one" />
      </div>
    </Chapter>
  )
}
