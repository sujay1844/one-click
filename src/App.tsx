import { lazy, Suspense, useEffect } from 'react'
import { Shop } from './chapters/Shop'
import { useClick } from './state/store'

const load = () => import('./Journey').then(({ Journey }) => ({ default: Journey }))
const Journey = lazy(load)

export const App = () => {
  const started = useClick((state) => state.started)
  // Fetched while you look at the lamp, so it is there by the time you press Buy.
  useEffect(() => {
    void load()
    void document.fonts.load('16px "Departure Mono"')
  }, [])
  return (
    <main>
      <Shop />
      {started && <Suspense><Journey /></Suspense>}
    </main>
  )
}
