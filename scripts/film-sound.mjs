// The film's sound, worked out from its cue sheet. Nothing is sampled, so there is nothing to license.
const RATE = 48000
const TAU = 2 * Math.PI
const note = (steps) => 220 * 2 ** (steps / 12)

// Semitones from A3. One chord every eight beats: A minor, F, C, G.
const CHORDS = [[-12, 0, 3, 7, 10], [-16, -4, 0, 3, 7], [-21, -9, -5, -2, 3], [-14, -2, 2, 5, 10]]
const WARM = [-21, -9, -2, 3, 7, 10]

/** Writes a sound into both channels, `pan` from -1 to 1. */
const add = ([left, right], at, seconds, volume, wave, pan = 0) => {
  const first = Math.round(at * RATE)
  const count = Math.min(Math.round(seconds * RATE), left.length - first)
  for (let index = Math.max(0, -first); index < count; index++) {
    const value = volume * wave(index / RATE, index)
    left[first + index] += value * Math.min(1, 1 - pan)
    right[first + index] += value * Math.min(1, 1 + pan)
  }
}

const sine = (frequency) => (t) => Math.sin(TAU * frequency * t)
/** Quick in, then dying away. */
const pluck = (frequency, decay) => (t) => Math.min(1, t * 400) * Math.exp(-t / decay) * (Math.sin(TAU * frequency * t) + 0.3 * Math.sin(2 * TAU * frequency * t))
/** Slow in and slow out, with two slightly different pitches so it moves. */
const pad = (frequency, seconds, rise = 0.8) => (t) =>
  Math.min(1, t / rise, Math.max(0, (seconds - t) / 0.8)) * (Math.sin(TAU * frequency * t) + Math.sin(TAU * frequency * 1.004 * t) + 0.25 * Math.sin(TAU * frequency * 2 * t))

/** Hiss through a filter that `brightness(t)` opens and closes, 0 to 1. */
const hiss = (loudness, brightness) => {
  let held = 0
  let seed = 7
  return (t) => {
    seed = (seed * 16807) % 2147483647
    held += (seed / 1073741824 - 1 - held) * brightness(t)
    return held * loudness(t)
  }
}
/** A tone sliding from one pitch to another. */
const slide = (from, to, seconds, loudness) => {
  let phase = 0
  return (t) => {
    phase += (TAU * from * (to / from) ** Math.min(1, t / seconds)) / RATE
    return Math.sin(phase) * loudness(t)
  }
}

const tap = (mix, at, volume = 0.5) => {
  add(mix, at, 0.05, volume, hiss((t) => Math.exp(-t / 0.006), () => 0.6))
  add(mix, at, 0.08, volume * 0.6, slide(320, 140, 0.05, (t) => Math.exp(-t / 0.02)))
}
const chord = (mix, at, seconds, volume, rise) => WARM.forEach((steps, index) => add(mix, at, seconds, volume, pad(note(steps), seconds, rise), index % 2 ? 0.4 : -0.4))

const SOUNDS = {
  press: (mix, at) => { tap(mix, at); tap(mix, at + 0.092, 0.3) },
  tick: (mix, at) => tap(mix, at, 0.18),
  bounce: (mix, at) => [0.35, 0.95, 1.35, 1.65, 1.85, 1.98].forEach((wait, index) => tap(mix, at + wait, 0.45 * 0.8 ** index)),
  bytes: (mix, at) => Array.from({ length: 24 }, (_, index) => add(mix, at + 0.2 + index * 0.075, 0.06, 0.07, pluck(note(24 + ((index * 5) % 12)), 0.018), index % 2 ? 0.5 : -0.5)),
  whoosh: (mix, at) => add(mix, at, 2.4, 0.9, hiss((t) => Math.sin(Math.PI * Math.min(1, t / 2.4)) ** 2, (t) => 0.01 + 0.05 * Math.sin(Math.PI * Math.min(1, t / 2.4)))),
  rows: (mix, at) => Array.from({ length: 40 }, (_, index) => add(mix, at + 1.8 + index * 0.045, 0.04, 0.035, pluck(note(12 + index * 0.6), 0.015))),
  slow: (mix, at) => { tap(mix, at); add(mix, at + 0.05, 2.05, 0.28, slide(330, 41, 1.9, (t) => Math.min(1, t * 20) * Math.max(0, 1 - t / 2.05))) },
  refused: (mix, at) => [0, 0.16].forEach((wait) => add(mix, at + wait, 0.13, 0.13, (t) => Math.sign(Math.sin(TAU * 110 * t)) * Math.min(1, t * 200, (0.13 - t) * 100))),
  plug: (mix, at) => { tap(mix, at, 0.8); add(mix, at + 0.1, 1.4, 0.6, slide(180, 28, 1, (t) => Math.exp(-t / 0.45))) },
  lost: (mix, at) => add(mix, at, 2.4, 0.1, pad(note(-24), 2.4, 0.3)),
  saved: (mix, at) => [3, 7, 10, 15].forEach((steps, index) => add(mix, at + index * 0.09, 0.9, 0.12, pluck(note(steps + 12), 0.25))),
  lamp: (mix, at) => { tap(mix, at, 0.35); chord(mix, at, 3, 0.05, 0.12) },
  end: (mix, at) => chord(mix, at, 3, 0.06, 0.05),
}

const wav = ([left, right]) => {
  const data = Buffer.alloc(44 + left.length * 4)
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22)
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34)
  data.write('data', 36); data.writeUInt32LE(data.length - 44, 40)
  const sample = (value) => Math.round(Math.tanh(value) * 32767)
  left.forEach((value, index) => {
    data.writeInt16LE(sample(value), 44 + index * 4)
    data.writeInt16LE(sample(right[index]), 46 + index * 4)
  })
  return data
}

/** The music starts when time slows, stops dead when the plug is pulled, and comes back when the order does. */
export const score = (cues, seconds, beat) => {
  const mix = [new Float32Array(Math.ceil(seconds * RATE)), new Float32Array(Math.ceil(seconds * RATE))]
  const startOf = (part) => cues.find(([, name]) => name.startsWith('shot:') && name.includes(part))[0]
  const [firstCut, secondCut] = cues.filter(([, name]) => name === 'plug').map(([time]) => time)
  const stretches = [[startOf('switch'), firstCut], [startOf('saved'), secondCut], [startOf('electrons'), startOf('ending')]]

  stretches.forEach(([from, to]) => {
    for (let at = from, count = 0; at < to - 0.05; at += beat / 2, count++) {
      const steps = CHORDS[Math.floor(count / 16) % CHORDS.length]
      const left = to - at
      if (count % 16 === 0) steps.forEach((step, index) => {
        const lasts = Math.min(8 * beat + 0.5, left)
        add(mix, at, lasts, 0.035, pad(note(step), lasts), index % 2 ? 0.5 : -0.5)
      })
      if (count % 2 === 0) add(mix, at, Math.min(0.3, left), 0.5, slide(110, 45, 0.08, (t) => Math.exp(-t / 0.09)))
      add(mix, at, Math.min(0.5, left), count % 4 === 0 ? 0.075 : 0.05, pluck(note(steps[1 + ((count * 3) % 4)] + 12), 0.14), count % 2 ? 0.6 : -0.6)
    }
  })
  cues.forEach(([time, name]) => SOUNDS[name]?.(mix, time))
  return wav(mix)
}
