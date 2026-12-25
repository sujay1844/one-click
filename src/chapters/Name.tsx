import { useRef, useState } from 'react'
import { encodeAnswer, encodeQuery, type Field } from '../engine/dns'
import { toHex } from '../engine/seal'
import { useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Choice, Result } from '../ui/controls'

const HOST = 'orders.deepa.example'
const ADDRESS = '192.0.2.48'
const COLUMNS = 12
const CELL = { width: 38, height: 34 }
const GRID_TOP = 408

const STOPS = [
  { name: 'Your computer', y: 44 },
  { name: 'Resolver', y: 116 },
  { name: 'Root', y: 188 },
  { name: 'example', y: 260 },
  { name: 'deepa.example', y: 332 },
]
const ROUTES = { browser: [0], resolver: [0, 1, 0], nobody: [0, 1, 2, 1, 3, 1, 4, 1, 0] }
const LINE_X = 130

export const Name = () => {
  const { settings: { addressKnownBy }, change } = useClick()
  const [replying, setReplying] = useState(false)
  const [picked, setPicked] = useState<Field | null>(null)
  const dot = useRef<SVGCircleElement>(null)

  const packet = replying ? encodeAnswer(HOST, 0x4c1d, ADDRESS, 300) : encodeQuery(HOST, 0x4c1d)
  const hex = toHex(packet.bytes)
  const field = picked && packet.fields.find(({ start }) => start === picked.start)
  const shown = field ?? packet.fields.find(({ name }) => name === (replying ? 'Address' : 'Name'))!
  const route = ROUTES[addressKnownBy]

  useProgress('name', (progress) => {
    const position = progress * (route.length - 1)
    const from = STOPS[route[Math.floor(position)]].y
    const to = STOPS[route[Math.min(route.length - 1, Math.floor(position) + 1)]].y
    dot.current!.setAttribute('cy', String(from + (to - from) * (position % 1)))
    setReplying(progress > 0.5)
  })

  return (
    <Chapter
      id="name"
      ground="sea"
      title="The shop has a name, not an address"
      body={
        <>
          <p>This page is loaded, but orders go to a different machine: <code>{HOST}</code>. Deepa is Kannada for lamp. To reach it, your browser needs a number, so it asks a resolver, which is a phone book run by your internet provider or someone like it.</p>
          <p>If the resolver has never heard of the shop, it works backward through the name, asking who is in charge of each part.</p>
        </>
      }
      controls={
        <>
          <Choice
            label="Who knows the address already?"
            value={addressKnownBy}
            options={[{ value: 'browser', label: 'You' }, { value: 'resolver', label: 'Resolver' }, { value: 'nobody', label: 'Nobody' }]}
            onChange={(value) => change({ addressKnownBy: value })}
          />
          <Result>{{ browser: 'Your browser remembers it from last time, so there is nothing to ask.', resolver: 'Someone nearby asked recently, so the resolver answers from memory.', nobody: 'The resolver has to ask three other servers before it can answer.' }[addressKnownBy]}</Result>
          <p className="aside">Tap any byte in the message to see what it means.</p>
        </>
      }
    >
      <svg viewBox="0 0 480 640" className="fill" role="group" aria-label="Your question traveling between name servers, above the bytes of the message itself">
        <path className="part" d={`M${LINE_X} ${STOPS[0].y} V${STOPS[4].y}`} />
        {STOPS.map(({ name, y }, index) => (
          <g key={name} opacity={route.includes(index) ? 1 : 0.4}>
            <circle className="face" cx={LINE_X} cy={y} r="17" />
            <text className="strong" x={LINE_X + 36} y={y + 6}>{name}</text>
          </g>
        ))}
        <circle ref={dot} className="click-dot" cx={LINE_X} r="11" />
        {packet.fields.map((candidate) => (
          <g key={candidate.start} className="bytes" role="button" tabIndex={0} aria-label={`${hex.slice(candidate.start, candidate.end).join('')} ${candidate.name}: ${candidate.meaning}`}
            onClick={() => setPicked(candidate)} onFocus={() => setPicked(candidate)}>
            {hex.slice(candidate.start, candidate.end).map((byte, offset) => {
              const index = candidate.start + offset
              const x = 12 + (index % COLUMNS) * CELL.width
              const y = GRID_TOP + Math.floor(index / COLUMNS) * CELL.height
              const active = shown.start === candidate.start
              return (
                <g key={index}>
                  <rect className={active ? 'solid' : 'blank'} x={x} y={y} width={CELL.width} height={CELL.height} />
                  <text className={active ? 'on-solid' : 'strong'} x={x + CELL.width / 2} y={y + 23} textAnchor="middle">{byte}</text>
                </g>
              )
            })}
          </g>
        ))}
        <text x="12" y="394">{replying ? 'The answer' : 'The question'}</text>
        <foreignObject x="12" y="584" width="456" height="56"><p className="caption">{shown.name}: {shown.meaning}</p></foreignObject>
      </svg>
    </Chapter>
  )
}
