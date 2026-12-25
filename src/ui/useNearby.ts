import { useEffect, useState, type RefObject } from 'react'

/** True while an element is within a screen or so of the viewport, so heavy scenes only exist when needed. */
export const useNearby = (element: RefObject<Element | null>) => {
  const [nearby, setNearby] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), { rootMargin: '120% 0px' })
    observer.observe(element.current!)
    return () => observer.disconnect()
  }, [element])
  return nearby
}
