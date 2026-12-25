import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { followRequest, meanStay, simulateFleet, type Arrival, type Kill, type Policy } from '../engine/loadBalancer'
import { progressOf, useProgress } from '../state/scroll'
import { Chapter } from '../ui/Chapter'
import { Choice, Result, Slider } from '../ui/controls'
import './Crowd.css'

const SERVERS = 8
const FINISH = 1 / SERVERS
/** Late enough that the lines have reached their usual length. */
const ARRIVES = 320
const FLIGHT = 8
const FLEET = { servers: SERVERS, steps: 640, finishChance: FINISH, seed: 19 }
const LONG_RUN = { ...FLEET, steps: 20000, seed: 5 }

/** Scroll to simulated steps. Time nearly stops while the balancer chooses for you. */
const PACE = [[0, 301], [0.12, ARRIVES - FLIGHT], [0.3, ARRIVES - FLIGHT + 2], [0.42, ARRIVES + 2], [1, 425]]

const BALANCER = { x: 240, top: 84, bottom: 124 }
const LINE = { foot: 546, pitch: 12, most: 33 }
const CELL = { width: 42, height: 9 }

type Point = [x: number, y: number]

const serverX = (server: number) => 30 + server * 60
const slotY = (slot: number) => LINE.foot - Math.min(slot, LINE.most) * LINE.pitch - CELL.height
const clamp = (value: number) => Math.min(1, Math.max(0, value))
const between = ([ax, ay]: Point, [bx, by]: Point, u: number): Point => [ax + (bx - ax) * u, ay + (by - ay) * u]
const box = (x: number, y: number, width: number) => `M${x - width / 2} ${y}h${width}v${CELL.height}h${-width}z`

const stepAt = (progress: number) => {
  const next = Math.max(1, PACE.findIndex(([at]) => at >= progress))
  const [[from, start], [to, end]] = [PACE[next - 1], PACE[next]]
  return start + ((progress - from) / (to - from)) * (end - start)
}

const inLine = ({ step, leaves, lost }: Arrival, now: number) => step <= now && now < (lost ? leaves : leaves + 1)

/** A finished request drops out below its server and stays there, so you can still find yours. */
const doneY = ({ leaves }: Arrival, now: number) => LINE.foot + Math.min(50, (now - leaves) * 16)

/** Where a request is in its server's line. It sinks below zero, into the server, as it finishes. */
const slotOf = (request: Arrival, waiting: Arrival[], now: number) =>
  waiting
    .filter((other) => other.server === request.server && other.step <= request.step && other !== request)
    .reduce((slot, other) => slot + 1 - clamp(now - other.leaves), -clamp(now - request.leaves))

const flightOf = (request: Arrival, index: number, waiting: Arrival[], now: number): Point | null => {
  const chosen = request.step - FLIGHT
  if (now < chosen - FLIGHT || now >= request.step) return null
  if (now < chosen) return between([BALANCER.x + (((index * 5) % 9) - 4) * 48, -10], [BALANCER.x, BALANCER.top], (now - chosen + FLIGHT) / FLIGHT)
  return between([BALANCER.x, BALANCER.bottom], [serverX(request.server), slotY(slotOf(request, waiting, now))], (now - chosen) / FLIGHT)
}

const describe = (request: Arrival, resent: boolean, ahead: number, now: number) => {
  if (now < request.step - FLIGHT) return resent ? 'Sent again' : 'Your click arrives'
  if (now < request.step) return request.looked.length > 1 ? 'Joins the shorter one' : 'Joins that line'
  if (now >= request.leaves) return 'Got through'
  return ahead > 0 ? `${ahead} ahead of you` : 'Your turn'
}

const stayFor = (policy: Policy, load: number) =>
  meanStay(simulateFleet({ ...LONG_RUN, policy, arrivalsPerStep: load }), FINISH)

const LESSON: Record<Policy, (stay: string, random: string) => string> = {
  random: (stay) => `The average request spends ${stay} times as long here as its work takes. Most of that is standing in line.`,
  'round-robin': (stay, random) => `The average request spends ${stay} times as long here as its work takes, down from ${random} at random. A slow job still holds up everyone behind it.`,
  'two-choices': (stay, random) => `The average request spends ${stay} times as long here as its work takes, down from ${random} at random. It only took one extra look.`,
}

const lostInLine = (dropped: number, yoursToo: boolean) => {
  if (dropped === 0) return 'Nobody was in line there.'
  return `${dropped} ${dropped === 1 ? 'request was' : 'requests were'} lost in line${yoursToo ? ', yours too, so it has to be sent again' : ''}.`
}

export const Crowd = () => {
  const [policy, setPolicy] = useState<Policy>('random')
  const [load, setLoad] = useState(0.9)
  const [kills, setKills] = useState<Kill[]>([])
  const others = useRef<SVGPathElement>(null)
  const looking = useRef<SVGPathElement>(null)
  const trail = useRef<SVGPathElement>(null)
  const you = useRef<SVGRectElement>(null)
  const status = useRef<SVGTextElement>(null)
  const longest = useRef<SVGTextElement>(null)
  const servers = useRef<(SVGGElement | null)[]>([])

  const { arrivals, history, dropped } = useMemo(
    () => simulateFleet({ ...FLEET, policy, arrivalsPerStep: load, kill: kills }),
    [policy, load, kills],
  )
  const yours = useMemo(() => followRequest(arrivals, ARRIVES, 2 * FLIGHT), [arrivals])
  const stay = useMemo(() => stayFor(policy, load).toFixed(1), [policy, load])
  const random = useMemo(() => stayFor('random', load).toFixed(1), [load])

  const draw = (progress: number) => {
    const now = stepAt(progress)
    const waiting = arrivals.filter((request) => inLine(request, now))
    const request = yours.findLast(({ step }) => now >= step - 2 * FLIGHT) ?? yours[0]
    const place = (each: Arrival, index: number): [Point, number] | null => {
      if (inLine(each, now)) return [[serverX(each.server), slotY(slotOf(each, waiting, now))], CELL.width]
      const point = flightOf(each, index, waiting, now)
      return point && [point, CELL.height]
    }

    others.current!.setAttribute('d', arrivals.map((each, index) => {
      const placed = yours.includes(each) ? null : place(each, index)
      return placed ? box(...placed[0], placed[1]) : ''
    }).join(''))

    const placed = place(request, 0)
    const [x, y] = placed?.[0] ?? [serverX(request.server), doneY(request, now)]
    const flying = placed?.[1] === CELL.height
    const size = flying ? { width: 22, height: 22 } : CELL
    you.current!.style.visibility = placed || now >= request.leaves ? 'visible' : 'hidden'
    Object.entries({ ...size, x: x - size.width / 2, y: flying ? y - 7 : y, rx: flying ? 11 : 0 })
      .forEach(([name, value]) => you.current!.setAttribute(name, String(value)))

    const choosing = flying && now >= request.step - FLIGHT
    const lengths = history[Math.floor(now)]
    trail.current!.setAttribute('d', choosing ? `M${BALANCER.x} ${BALANCER.bottom}L${x} ${y}` : '')
    looking.current!.setAttribute('d', choosing
      ? request.looked.map((server) => `M${BALANCER.x} ${BALANCER.bottom}L${serverX(server)} ${slotY(lengths[server])}`).join('')
      : '')
    status.current!.textContent = describe(request, request !== yours[0], Math.ceil(slotOf(request, waiting, now)), now)
    longest.current!.textContent = `Longest line ${Math.max(...lengths)}`
    servers.current.forEach((group, server) => {
      group!.setAttribute('aria-pressed', String(kills.some((kill) => kill.server === server && kill.step <= now)))
      group!.querySelector('text')!.textContent = String(lengths[server])
      group!.setAttribute('aria-label', `Stop server ${server + 1}, ${lengths[server]} in line`)
    })
  }
  useProgress('crowd', draw)
  useEffect(() => draw(progressOf('crowd')), [arrivals])

  const toggle = (server: number) => {
    const step = Math.floor(stepAt(progressOf('crowd')))
    const rest = kills.filter((kill) => kill.server !== server)
    const dead = kills.some((kill) => kill.server === server && kill.step <= step)
    if (!dead && rest.length === SERVERS - 1) return
    setKills(dead ? rest : [...rest, { server, step }])
  }
  const onKey = (event: KeyboardEvent, server: number) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    toggle(server)
  }

  return (
    <Chapter
      id="crowd"
      ground="rack"
      title="One server of many"
      body={
        <>
          <p>Other people are shopping the Deepavali sale too, so the shop runs on many servers. A load balancer takes each request, yours included, and picks a server for it.</p>
          <p>Pick one at random and some lines grow as long as Silk Board at 6 pm while other servers sit idle. Pick two and join the shorter line, and most of that goes away. In theory, with servers 99% busy, the average time falls from 100 times the work to about 5.4. A third pick adds little.</p>
        </>
      }
      controls={
        <>
          <Choice
            label="How to pick a server"
            value={policy}
            options={[{ value: 'random', label: 'At random' }, { value: 'round-robin', label: 'Take turns' }, { value: 'two-choices', label: 'Better of two' }]}
            onChange={setPolicy}
          />
          <Slider label="How busy the servers are" value={load} min={0.5} max={0.95} step={0.05} reading={`${Math.round(load * 100)}%`} onChange={setLoad} />
          <Result>
            {kills.length === 0
              ? LESSON[policy](stay, random)
              : `${lostInLine(dropped, yours.length > 1)} The servers still running share the work.`}
          </Result>
          <p>Press a server to stop it or start it again.</p>
        </>
      }
    >
      <svg viewBox="0 0 480 640" className="fill" role="group" aria-label="Requests fall into a load balancer, which sends each one to the line above one of eight servers. Yours is the orange one.">
        <path ref={others} className="crowd-others" />
        <path ref={looking} className="crowd-looking" />
        <path ref={trail} className="click-line" strokeWidth="4" />
        <rect ref={you} className="click-dot" />
        {Array.from({ length: SERVERS }, (_, server) => (
          <g
            key={server} ref={(group) => { servers.current[server] = group }} className="crowd-server"
            role="button" tabIndex={0} aria-pressed="false"
            onClick={() => toggle(server)} onKeyDown={(event) => onKey(event, server)}
          >
            <rect className="reach" x={serverX(server) - 28} y="150" width="56" height="446" />
            <rect className="box" x={serverX(server) - 24} y="550" width="48" height="42" />
            <path className="cross" d={`M${serverX(server) - 12} 560l24 22m0 -22l-24 22`} />
            <text className="on-solid" x={serverX(server)} y="577" textAnchor="middle" />
          </g>
        ))}
        <rect className="solid" x={BALANCER.x - 100} y={BALANCER.top} width="200" height={BALANCER.bottom - BALANCER.top} />
        <text className="on-solid" x={BALANCER.x} y="110" textAnchor="middle">Load balancer</text>
        <text ref={status} x="6" y="628" />
        <text ref={longest} x="474" y="628" textAnchor="end" />
      </svg>
    </Chapter>
  )
}
