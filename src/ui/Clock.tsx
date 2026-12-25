import { useRef } from 'react'
import { usePosition } from '../state/scroll'

export const Clock = () => {
  const digits = useRef<HTMLSpanElement>(null)
  usePosition(({ time }) => {
    digits.current!.textContent = time.toFixed(6).padStart(10, '0')
  })
  return (
    <div className="clock" role="timer" aria-label="Time since your click began">
      <span ref={digits}>000.000000</span> ms
    </div>
  )
}
