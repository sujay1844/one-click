const trim = (value: number) => (value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2))

export const formatMs = (ms: number) => {
  if (ms === 0) return '0'
  if (ms >= 1000) return `${trim(ms / 1000)} s`
  if (ms >= 1) return `${trim(ms)} ms`
  if (ms >= 0.001) return `${trim(ms * 1000)} µs`
  return `${trim(ms * 1e6)} ns`
}

const UNITS: [name: string, seconds: number][] = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]]

/** How long something would take if time ran a million times slower: a microsecond becomes a second. */
export const slowed = (ms: number) => {
  const seconds = ms * 1000
  if (seconds < 1) return seconds < 0.1 ? 'less than a tenth of a second' : `${seconds.toFixed(1)} seconds`
  const largest = UNITS.findIndex(([, size]) => seconds >= size)
  const smallest = Math.min(largest + 1, UNITS.length - 1)
  const rounded = Math.round(seconds / UNITS[smallest][1]) * UNITS[smallest][1]
  let rest = rounded
  return UNITS.slice(Math.max(0, largest - 1), smallest + 1)
    .map(([name, size]) => {
      const count = Math.floor(rest / size)
      rest -= count * size
      return count ? `${count} ${name}${count === 1 ? '' : 's'}` : ''
    })
    .filter(Boolean)
    .join(' ')
}
