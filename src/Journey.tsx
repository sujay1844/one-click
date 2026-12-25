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
import { Switch } from './chapters/Switch'
import { Target } from './chapters/Target'
import { Boundary } from './ui/Boundary'
import { Clock } from './ui/Clock'
import { Receipt } from './ui/Receipt'

const LAYERS = [Switch, Queue, Target, Name, Secret, Bytes, Glass, Crowd, Once, Page, Promise, Electrons, Light]

export const Journey = () => (
  <>
    {LAYERS.map((Layer, index) => <Boundary key={index}><Layer /></Boundary>)}
    <Ending />
    <Clock />
    <Receipt />
  </>
)
