import { Bytes } from './chapters/Bytes'
import { Crowd } from './chapters/Crowd'
import { Electrons } from './chapters/Electrons'
import { Ending } from './chapters/Ending'
import { Glass } from './chapters/Glass'
import { Light } from './chapters/Light'
import { Name } from './chapters/Name'
import { Once } from './chapters/Once'
import { Page } from './chapters/Page'
import { Promise } from './chapters/Promise'
import { Queue } from './chapters/Queue'
import { Secret } from './chapters/Secret'
import { Shop } from './chapters/Shop'
import { Switch } from './chapters/Switch'
import { Target } from './chapters/Target'
import { useClick } from './state/store'
import { Boundary } from './ui/Boundary'
import { Clock } from './ui/Clock'
import { Receipt } from './ui/Receipt'

const JOURNEY = [Switch, Queue, Target, Name, Secret, Bytes, Glass, Crowd, Once, Page, Promise, Electrons, Light]

export const App = () => {
  const started = useClick((state) => state.started)
  return (
    <>
      <main>
        <Shop />
        {started && JOURNEY.map((Layer, index) => <Boundary key={index}><Layer /></Boundary>)}
        {started && <Ending />}
      </main>
      {started && <><Clock /><Receipt /></>}
    </>
  )
}
