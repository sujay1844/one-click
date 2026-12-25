import { useRef, useState } from 'react'
import { runEventLoop, slice, type Task } from '../engine/eventLoop'
import { FIGURES } from '../engine/figures'
import { formatMs } from '../engine/format'
import { useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Action, Choice, Result, Slider } from '../ui/controls'

const LANE = { top: 70, bottom: 600, left: 190, width: 270 }
const WAITING_X = 96

const schedule = (work: number, sliced: boolean) => {
  const script: Task = { id: 'script', label: 'Script', arrives: 0, duration: work, priority: 'normal' }
  const arrives = work * 0.2
  const tasks: Task[] = [
    ...(work > 0 ? (sliced ? slice(script, 8) : [script]) : []),
    { id: 'timer', label: 'Timer', arrives: arrives * 0.5, duration: 5, priority: 'normal' },
    { id: 'click', label: 'Your click', arrives, duration: FIGURES.handlerMs.value, priority: 'input' },
  ]
  return runEventLoop(tasks)
}

export const Queue = () => {
  const change = useClick((state) => state.change)
  const [work, setWork] = useState(30)
  const [sliced, setSliced] = useState(false)
  const [frozenFor, setFrozenFor] = useState<number | null>(null)
  const playhead = useRef<SVGGElement>(null)
  const dot = useRef<SVGCircleElement>(null)

  const ran = schedule(work, sliced)
  const click = ran.find(({ id }) => id === 'click')!
  const end = Math.max(40, ...ran.map(({ ends }) => ends))
  const y = (ms: number) => LANE.top + (ms / end) * (LANE.bottom - LANE.top)

  useProgress('queue', (progress) => {
    const now = click.arrives + progress * (click.waited + click.duration)
    playhead.current!.setAttribute('transform', `translate(0 ${y(now)})`)
    dot.current!.setAttribute('cy', String(y(now)))
    dot.current!.setAttribute('cx', String(now >= click.starts ? LANE.left : WAITING_X))
  })

  const update = (nextWork: number, nextSliced: boolean) => {
    setWork(nextWork)
    setSliced(nextSliced)
    change({ busyMs: schedule(nextWork, nextSliced).find(({ id }) => id === 'click')!.waited })
  }

  const freeze = () => {
    const began = performance.now()
    while (performance.now() - began < work);
    setFrozenFor(performance.now() - began)
  }

  return (
    <Chapter
      id="queue"
      ground="browser"
      title="Your click waits its turn"
      body={
        <>
          <p>A web page does nearly everything on one thread, one task at a time. If a script is already running, your click has to wait until it finishes. Nothing can interrupt it.</p>
          <p>Clicks do get to skip ahead of ordinary tasks that are still waiting.</p>
        </>
      }
      controls={
        <>
          <Slider label="A script is running for" value={work} min={0} max={400} step={10} reading={formatMs(work)} onChange={(value) => update(value, sliced)} />
          <Choice label="How it runs" value={sliced} options={[{ value: false, label: 'All at once' }, { value: true, label: 'In 8 ms slices' }]} onChange={(value) => update(work, value)} />
          <Result>{click.waited === 0 ? 'Your click runs right away.' : `Your click waits ${formatMs(click.waited)}.`}</Result>
          <Action onClick={freeze} disabled={work === 0}>Freeze this page for {formatMs(work)}</Action>
          {frozenFor !== null && <Result>This page just stopped for {formatMs(frozenFor)}. It could not scroll a control or answer a click.</Result>}
        </>
      }
    >
      <svg viewBox="0 0 480 640" className="fill" role="img" aria-label={`The main thread as a column of tasks. Your click arrives and waits ${formatMs(click.waited)} before it runs.`}>
        <text x={LANE.left} y="44">Main thread</text>
        <text x={WAITING_X} y="44" textAnchor="middle">Waiting</text>
        <rect className="part" x={LANE.left} y={LANE.top} width={LANE.width} height={LANE.bottom - LANE.top} />
        {ran.map((task) => {
          const height = Math.max(3, y(task.ends) - y(task.starts) - 2)
          const yours = task.id === 'click'
          return (
            <g key={task.id}>
              <rect className={yours ? 'click-dot' : 'solid'} x={LANE.left} y={y(task.starts)} width={LANE.width} height={yours ? Math.max(8, height) : height} />
              {height > 26 && !yours && <text className="on-solid" x={LANE.left + 14} y={y(task.starts) + 22}>{task.label}, {formatMs(task.duration)}</text>}
            </g>
          )
        })}
        <path className="part" d={`M${WAITING_X} ${y(click.arrives)} V${y(click.starts)}`} />
        <g ref={playhead}><path className="part" d={`M20 0 H${LANE.left + LANE.width + 10}`} strokeDasharray="4 5" /></g>
        <circle ref={dot} className="click-dot" cx={WAITING_X} r="14" />
      </svg>
    </Chapter>
  )
}
