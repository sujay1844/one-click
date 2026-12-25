import { useEffect, useRef } from 'react'
import { CITIES, DATA_CENTERS } from '../engine/cities'
import { formatMs } from '../engine/format'
import { greatCircleKm, vacuumMs } from '../engine/geo'
import { progressOf, useProgress } from '../state/scroll'
import { useClick } from '../state/store'
import { Chapter } from '../ui/Chapter'
import { Pick, Result } from '../ui/controls'
import { drawGlobe } from './Globe'

export const Glass = () => {
  const { settings: { home, server }, timeline: { roundTrip }, change } = useClick()
  const canvas = useRef<HTMLCanvasElement>(null)
  const km = greatCircleKm(home, server)
  const draw = () => drawGlobe(canvas.current!, home, server, progressOf('glass'))

  useProgress('glass', draw)
  useEffect(() => {
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [home, server])

  return (
    <Chapter
      id="glass"
      ground="sea"
      title="Light crosses the sea floor"
      screens={4}
      body={
        <>
          <p>Your order is now flashes of light in a strand of glass about as thick as a hair. Light travels through glass about a third slower than through empty space, and cables rarely take the straight line we draw here.</p>
          <p>No one can write code that makes this part faster. The only fix is to move the shop closer to you. From Bangalore, try Singapore and then Mumbai.</p>
        </>
      }
      controls={
        <>
          <Pick label="You are near" value={home.name} options={CITIES.map(({ name }) => name)} onChange={(name) => change({ home: CITIES.find((city) => city.name === name)! })} />
          <Pick label="The shop runs in" value={server.name} options={DATA_CENTERS.map(({ name }) => name)} onChange={(name) => change({ server: DATA_CENTERS.find((place) => place.name === name)! })} />
          <Result>{Math.round(km).toLocaleString('en-US')} km apart. There and back takes about {formatMs(roundTrip)}. Physics allows no less than {formatMs(2 * vacuumMs(km))}.</Result>
          <p className="aside">We guessed your city from your clock’s time zone. Nothing was looked up.</p>
        </>
      }
    >
      <canvas ref={canvas} className="fill" role="img" aria-label={`A globe with your click traveling from ${home.name} to ${server.name}`} />
    </Chapter>
  )
}
