/** A browser main thread: one thing at a time, and nothing interrupts a task that has started. */

export type Priority = 'input' | 'normal'

export interface Task {
  id: string
  label: string
  arrives: number
  duration: number
  priority: Priority
}

export interface Ran extends Task {
  starts: number
  ends: number
  waited: number
}

const RANK: Record<Priority, number> = { input: 0, normal: 1 }

export const runEventLoop = (tasks: Task[]): Ran[] => {
  const waiting = tasks.toSorted((a, b) => a.arrives - b.arrives)
  const ran: Ran[] = []
  let now = 0
  while (waiting.length) {
    now = Math.max(now, waiting[0].arrives)
    const ready = waiting.filter((task) => task.arrives <= now)
    const next = ready.toSorted((a, b) => RANK[a.priority] - RANK[b.priority] || a.arrives - b.arrives)[0]
    waiting.splice(waiting.indexOf(next), 1)
    ran.push({ ...next, starts: now, ends: now + next.duration, waited: now - next.arrives })
    now += next.duration
  }
  return ran
}

/** The same work cut into slices, yielding to the event loop between them. */
export const slice = (task: Task, sliceLength: number): Task[] =>
  Array.from({ length: Math.ceil(task.duration / sliceLength) }, (_, index) => ({
    ...task,
    id: `${task.id}-${index}`,
    duration: Math.min(sliceLength, task.duration - index * sliceLength),
  }))
