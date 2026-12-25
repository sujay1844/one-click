import { useMemo, useRef, useState } from 'react'
import { dispatchThrough } from '../engine/dispatch'
import { phaseAt } from '../engine/timeline'
import { useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Choice, Result } from '../ui/controls'

const LAYERS = [
  { name: 'html', size: 200 },
  { name: 'body', size: 178 },
  { name: 'main', size: 146 },
  { name: 'form', size: 108 },
  { name: 'button', size: 66 },
]
const SHEET = { name: 'sheet', size: 178 }
const GAP = 88

/** Isometric: x and y lie on the page, z rises out of it. */
const project = (x: number, y: number, z: number): [number, number] => [205 + (x - y) * 0.86, 500 + (x + y) * 0.42 - z]

const face = (size: number, z: number) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => project(x * size * 0.5, y * size * 0.5, z).join(',')).join(' ')

export const Target = () => {
  const segment = useClick(({ timeline }) => timeline.segments.find(({ chapter }) => chapter === 'target')!)
  const [covered, setCovered] = useState(false)
  const [stops, setStops] = useState(false)
  const dot = useRef<SVGCircleElement>(null)
  const caption = useRef<SVGTextElement>(null)

  const layers = covered ? [LAYERS[0], LAYERS[1], SHEET] : LAYERS
  const heard = useMemo(
    () => dispatchThrough(layers.map(({ name }) => name), stops ? layers.at(-1)!.name : null),
    [covered, stops],
  )
  const heightOf = (name: string) => (name === 'sheet' ? LAYERS.length : LAYERS.findIndex((layer) => layer.name === name)) * GAP
  const pageHears = heard.some(({ layer, phase }) => layer === 'body' && phase === 'bubble')

  useProgress('target', (progress) => {
    const { name, within } = phaseAt(segment, progress)
    const top = heightOf(heard.find(({ phase }) => phase === 'target')!.layer)
    if (name === 'hit') {
      const z = 560 + (top - 560) * Math.min(1, within * 1.4)
      dot.current!.setAttribute('cy', String(project(0, 0, z)[1]))
      caption.current!.textContent = within * 1.4 < 1 ? 'What is under the pointer?' : `Hit: ${heard.find(({ phase }) => phase === 'target')!.layer}`
      return
    }
    const position = within * (heard.length - 1)
    const from = Math.floor(position)
    const to = Math.min(heard.length - 1, from + 1)
    const z = heightOf(heard[from].layer) + (heightOf(heard[to].layer) - heightOf(heard[from].layer)) * (position - from)
    const { layer, phase } = heard[Math.round(position)]
    dot.current!.setAttribute('cy', String(project(0, 0, z)[1]))
    caption.current!.textContent = { capture: `On the way in: ${layer}`, target: `Arrived: ${layer}`, bubble: `On the way out: ${layer}` }[phase]
  })

  return (
    <Chapter
      id="target"
      ground="browser"
      title="The browser works out what you hit"
      body={
        <>
          <p>The mouse only reported movement and buttons. The browser knows where the pointer ended up, so it looks through the page to find what is on top there.</p>
          <p>Then it announces the click to every element that contains the button, from the outside in, and again from the inside out. Any of them can listen, and any of them can stop it.</p>
        </>
      }
      controls={
        <>
          <Choice label="Over the button there is" value={covered} options={[{ value: false, label: 'Nothing' }, { value: true, label: 'An invisible sheet' }]} onChange={setCovered} />
          <Choice label="The element you hit" value={stops} options={[{ value: false, label: 'Passes it on' }, { value: true, label: 'Stops it there' }]} onChange={setStops} />
          <Result>
            {covered
              ? 'The sheet takes the click. Buy never hears it, and you would think the shop was broken.'
              : pageHears ? 'The button hears it, and so does the rest of the page.' : 'The button hears it. A menu waiting for clicks elsewhere would stay open.'}
          </Result>
        </>
      }
    >
      <svg viewBox="0 0 480 640" className="fill" role="img" aria-label="The page pulled apart into stacked layers: html, body, main, form and button, with your click passing through them">
        {LAYERS.map(({ name, size }, index) => {
          const [x, y] = project(size * 0.5, -size * 0.5, index * GAP)
          return (
            <g key={name}>
              <polygon className={name === 'button' ? 'solid' : 'face'} points={face(size, index * GAP)} />
              <text x={x + 14} y={y + 5}>{name}</text>
            </g>
          )
        })}
        {covered && <polygon className="ghost" points={face(SHEET.size, LAYERS.length * GAP)} />}
        <circle ref={dot} className="click-dot" cx={project(0, 0, 0)[0]} r="13" />
        <text ref={caption} x="205" y="625" textAnchor="middle" />
      </svg>
    </Chapter>
  )
}
