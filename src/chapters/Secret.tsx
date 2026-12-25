import { useRef } from 'react'
import { formatMs } from '../engine/format'
import { toHex } from '../engine/seal'
import { useProgress } from '../state/scroll'
import { useSession } from '../state/session'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Action, Choice, Result } from '../ui/controls'

const YOU = 70
const SHOP = 410
const MESSAGES = [
  { text: 'Hello?', from: YOU, y: 100, watched: 'Someone is calling the shop' },
  { text: 'Hello. Go ahead.', from: SHOP, y: 170, watched: 'The shop picked up' },
  { text: 'Here is half a key', from: YOU, y: 240, watched: 'Half a key, in the open' },
  { text: 'Here is my half, and my ID', from: SHOP, y: 310, watched: 'The other half, in the open' },
]

const short = (bytes?: Uint8Array) => (bytes ? toHex(bytes.slice(0, 6)).join(' ') : '…')

export const Secret = () => {
  const { settings: { warmConnection }, timeline: { roundTrip }, change } = useClick()
  const { handshake, renew } = useSession()
  const dot = useRef<SVGCircleElement>(null)
  const arrows = useRef<(SVGGElement | null)[]>([])
  const secrets = useRef<SVGGElement>(null)
  const watcher = useRef<SVGTextElement>(null)

  useProgress('secret', (progress) => {
    const position = Math.min(MESSAGES.length - 0.001, (progress / 0.85) * MESSAGES.length)
    const index = Math.floor(position)
    const { from, y, watched } = MESSAGES[index]
    const to = from === YOU ? SHOP : YOU
    const done = progress >= 0.85
    dot.current!.setAttribute('cx', String(done ? YOU : from + (to - from) * (position - index)))
    dot.current!.setAttribute('cy', String(done ? 420 : y + 24 * (position - index)))
    arrows.current.forEach((arrow, i) => { arrow!.style.opacity = i < index || done ? '1' : i === index ? '0.7' : '0.18' })
    secrets.current!.style.opacity = done ? '1' : '0.18'
    watcher.current!.textContent = done ? 'Both halves, but not the secret' : watched
  })

  return (
    <Chapter
      id="secret"
      ground="sea"
      title="Two strangers agree on a secret"
      screens={4}
      body={
        <>
          <p>Anyone between you and the shop can listen. So each side sends half of a key in the open and keeps a private part to itself. Combining your private part with their public half gives both of you the same secret, and a listener who saw everything still cannot work it out.</p>
          <p>It is clever, but it takes two full trips there and back before your order can leave.</p>
        </>
      }
      controls={
        <>
          <Choice
            label="Your connection to the shop"
            value={warmConnection}
            options={[{ value: false, label: 'New' }, { value: true, label: 'Already open' }]}
            onChange={(value) => change({ warmConnection: value })}
          />
          <Result>{warmConnection ? `Already agreed, so you skip all of this and save ${formatMs(2 * roundTrip)}.` : `Two round trips cost ${formatMs(2 * roundTrip)}.`}</Result>
          <Action onClick={renew}>Agree on a new secret</Action>
          <p className="aside">Your browser just did this for real, using {handshake?.curve ?? 'its own cryptography'}. Both sides ran here, on your machine.</p>
        </>
      }
    >
      <svg viewBox="0 0 480 640" className="fill" role="img" aria-label="Messages passing between you and the shop, ending with both holding the same secret">
        <text className="strong" x={YOU} y="40" textAnchor="middle">You</text>
        <text className="strong" x={SHOP} y="40" textAnchor="middle">Shop</text>
        <path className="part" d={`M${YOU} 60 V400 M${SHOP} 60 V400`} />
        {MESSAGES.map(({ text, from, y }, index) => {
          const to = from === YOU ? SHOP : YOU
          const tip = from === YOU ? -10 : 10
          return (
            <g key={text} ref={(element) => { arrows.current[index] = element }}>
              <path className="line" strokeWidth="2" d={`M${from} ${y} L${to} ${y + 24} m${tip} -8 L${to} ${y + 24} l${tip} 6`} />
              <text className="strong" x="240" y={y - 4} textAnchor="middle">{text}</text>
            </g>
          )
        })}
        <g ref={secrets}>
          <rect className="face" x="10" y="440" width="220" height="82" />
          <rect className="face" x="250" y="440" width="220" height="82" />
          <text x="24" y="470">Your secret</text>
          <text x="264" y="470">Their secret</text>
          <text className="strong hex" x="24" y="502">{short(handshake?.yourSecret)}</text>
          <text className="strong hex" x="264" y="502">{short(handshake?.shopSecret)}</text>
        </g>
        <circle ref={dot} className="click-dot" r="12" />
        <text x="240" y="570" textAnchor="middle">What a listener sees</text>
        <text ref={watcher} className="strong" x="240" y="602" textAnchor="middle" />
      </svg>
    </Chapter>
  )
}
