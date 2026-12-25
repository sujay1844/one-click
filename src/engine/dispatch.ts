/** Sends a genuine click through genuine elements and writes down who heard it, in order. */

export type Listener = 'capture' | 'target' | 'bubble'

export interface Heard {
  layer: string
  phase: Listener
}

const PHASES: Record<number, Listener> = {
  [Event.CAPTURING_PHASE]: 'capture',
  [Event.AT_TARGET]: 'target',
  [Event.BUBBLING_PHASE]: 'bubble',
}

/** `layers` runs from the outermost element to the one that was hit. */
export const dispatchThrough = (layers: string[], stopAt: string | null): Heard[] => {
  const heard: Heard[] = []
  const elements = layers.map((layer) => {
    const element = document.createElement('div')
    const listen = (event: Event) => {
      const phase = PHASES[event.eventPhase]
      if (phase === 'target' && heard.at(-1)?.phase === 'target') return
      heard.push({ layer, phase })
    }
    element.addEventListener('click', listen, { capture: true })
    element.addEventListener('click', (event) => {
      listen(event)
      if (layer === stopAt) event.stopPropagation()
    })
    return element
  })
  elements.reduce((parent, child) => (parent.append(child), child))
  elements.at(-1)!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  return heard
}
