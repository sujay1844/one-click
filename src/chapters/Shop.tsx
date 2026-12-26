import { useEffect, useRef, useState } from 'react'
import { useClick } from '../state/store'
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
      <header ref={name} className="shop-name">
        One Click
        <a href="https://github.com/sujay1844/one-click" target="_blank" rel="noreferrer" aria-label="Source code on GitHub (opens in a new tab)">
          <svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true">
            <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
          </svg>
        </a>
      </header>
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
