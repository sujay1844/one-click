import { useEffect, useRef, useState } from 'react'
import { useClick } from '../state/store'
import { SourceLink } from '../ui/SourceLink'
import { createLampScene } from './LampScene'

export const Shop = () => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const name = useRef<HTMLElement>(null)
  const product = useRef<HTMLDivElement>(null)
  const pressedAt = useRef<number | null>(null)
  const [pressing, setPressing] = useState(false)
  const { started, start, settings } = useClick()

  useEffect(() => {
    const lamp = createLampScene(canvas.current!, {
      gap: () => [name.current!.offsetTop + name.current!.offsetHeight, product.current!.offsetTop - 12],
    })
    if (!lamp) return
    const observer = new ResizeObserver(lamp.resize)
    observer.observe(canvas.current!)
    observer.observe(product.current!)
    return () => { observer.disconnect(); lamp.dispose() }
  }, [])

  const press = (at: number) => {
    pressedAt.current ??= at
    setPressing(true)
  }
  const release = () => setPressing(false)

  const buy = (at: number) => {
    if (started) return
    const held = pressedAt.current === null ? settings.holdMs : at - pressedAt.current
    start(Math.min(2000, Math.max(1, held)))
  }

  return (
    <section className="shop ground-shop" aria-labelledby="shop-title">
      <canvas ref={canvas} aria-label="A black desk lamp with a domed shade, switched off" role="img" />
      <header ref={name} className="shop-name">One Click</header>
      <SourceLink />
      <div ref={product} className="product">
        <h1 id="shop-title">Lamp</h1>
        <p>It switches on when your order is confirmed.</p>
        <button
          className={`buy ${pressing || started ? 'is-yours' : ''}`}
          onPointerDown={(event) => press(event.timeStamp)}
          onPointerLeave={release}
          onPointerUp={release}
          onKeyDown={(event) => !event.repeat && [' ', 'Enter'].includes(event.key) && press(event.timeStamp)}
          onKeyUp={release}
          onClick={(event) => buy(event.timeStamp)}
          disabled={started}
        >
          Buy <span>₹1,499</span>
        </button>
        {started
          ? <p className="held" role="status">You held the button for <strong>{settings.holdMs.toFixed(0)} ms</strong>. Time is now running a million times slower. Scroll to move it forward.</p>
          : <p className="fine">Nothing is charged. You will see where the click goes.</p>}
      </div>
    </section>
  )
}
