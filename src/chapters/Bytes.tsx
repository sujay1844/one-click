import { useEffect, useMemo, useRef, useState } from 'react'
import { encodeFrame, encodeHeaders, FLAG, FRAME, type Header } from '../engine/http2'
import { flipBit, open, seal, toHex, type Sealed } from '../engine/seal'
import { useProgress } from '../state/scroll'
import { useSession } from '../state/session'
import { Chapter } from '../ui/Chapter'
import { Action, Choice, Result } from '../ui/controls'
import './Bytes.css'

const HEADERS: Header[] = [
  [':method', 'POST'],
  [':scheme', 'https'],
  [':path', '/orders'],
  [':authority', 'orders.deepa.example'],
  ['content-type', 'application/json'],
  ['idempotency-key', 'ondu-lamp-kodi-0001'],
]
const AS_TEXT = HEADERS.map(([name, value]) => `${name}: ${value}\r\n`).join('').length

const pack = (note: string, again: boolean) => {
  const first = encodeHeaders(HEADERS)
  const { encoded } = again ? encodeHeaders(HEADERS, first.remembered) : first
  const body = [...new TextEncoder().encode(JSON.stringify({ item: 'lamp', quantity: 1, note }))]
  const stream = again ? 3 : 1
  const frames = [
    ...encodeFrame(FRAME.headers, FLAG.endHeaders, stream, encoded.flatMap(({ bytes }) => bytes)),
    ...encodeFrame(FRAME.data, FLAG.endStream, stream, body),
  ]
  return { encoded, body, frames, headerBytes: encoded.reduce((sum, { bytes }) => sum + bytes.length, 0) }
}

export const Bytes = () => {
  const handshake = useSession((state) => state.handshake)
  const [note, setNote] = useState('Happy Deepavali')
  const [again, setAgain] = useState(false)
  const [sealed, setSealed] = useState<Sealed | null>(null)
  const [flipped, setFlipped] = useState<number | null>(null)
  const [accepted, setAccepted] = useState(true)
  const scene = useRef<HTMLDivElement>(null)
  const { encoded, body, frames, headerBytes } = useMemo(() => pack(note, again), [note, again])

  useEffect(() => {
    if (!handshake) return
    let current = true
    setFlipped(null)
    setAccepted(true)
    void seal(Uint8Array.from(frames), handshake.key).then((result) => current && setSealed(result))
    return () => { current = false }
  }, [frames, handshake])

  const tamper = async () => {
    if (!sealed || !handshake) return
    if (flipped !== null) {
      setFlipped(null)
      setAccepted(true)
      return
    }
    const bit = Math.floor(sealed.bytes.length * 4)
    setFlipped(bit)
    setAccepted((await open(flipBit(sealed, bit), handshake.key)) !== null)
  }

  useProgress('bytes', (progress) => {
    scene.current!.dataset.step = progress < 0.3 ? 'text' : progress < 0.65 ? 'packed' : 'sealed'
  })

  const arriving = sealed && flipped !== null ? flipBit(sealed, flipped) : sealed

  return (
    <Chapter
      id="bytes"
      ground="sea"
      title="Your order becomes bytes"
      body={
        <>
          <p>The order starts as words. Common ones shrink to a single byte, because both sides hold the same list of 61 and can say “number 3” instead of “POST”. Anything new is spelled out once, then remembered.</p>
          <p>Then the whole thing is sealed with the secret you just agreed on.</p>
        </>
      }
      controls={
        <>
          <div className="pick">
            <label htmlFor="gift-note">Gift note</label>
            <input id="gift-note" value={note} maxLength={40} autoComplete="off" onChange={(event) => setNote(event.target.value)} />
          </div>
          <Choice label="This is your" value={again} options={[{ value: false, label: 'First request' }, { value: true, label: 'Second request' }]} onChange={setAgain} />
          <Result>The headers shrink from {AS_TEXT} bytes to {headerBytes}.</Result>
          <Action onClick={tamper} disabled={!sealed}>{flipped === null ? 'Change one bit on the way' : 'Put the bit back'}</Action>
          <Result>{accepted ? 'The shop opens it and finds your order intact.' : 'One bit is wrong, so the shop refuses the whole message.'}</Result>
        </>
      }
    >
      <div className="wire" ref={scene} data-step="text">
        <ul className="wire-plain">
          {encoded.map(({ header: [name, value], bytes }) => (
            <li key={name}>
              <span className="wire-words"><b>{name}</b> {value}</span>
              <span className="wire-hex">{toHex(bytes).join(' ')}</span>
            </li>
          ))}
          <li>
            <span className="wire-words">{new TextDecoder().decode(Uint8Array.from(body))}</span>
            <span className="wire-hex">{toHex(body).join(' ')}</span>
          </li>
        </ul>
        <p className="wire-sealed" aria-label={`${arriving?.bytes.length ?? 0} sealed bytes`}>
          {arriving && toHex(arriving.bytes).map((byte, index) => (
            <span key={index} className={flipped !== null && index === flipped >> 3 ? 'is-flipped' : undefined}>{byte}</span>
          ))}
        </p>
      </div>
    </Chapter>
  )
}
