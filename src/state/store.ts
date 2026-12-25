import { create } from 'zustand'
import { defaultServer, guessHome } from '../engine/cities'
import { FIGURES } from '../engine/figures'
import { buildTimeline, type Settings, type Timeline } from '../engine/timeline'

const home = guessHome(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date().getTimezoneOffset())

export const DEFAULT_SETTINGS: Settings = {
  holdMs: FIGURES.holdMs.value,
  pollingHz: 125,
  busyMs: 24,
  addressKnownBy: 'resolver',
  warmConnection: false,
  home,
  server: defaultServer(home),
  doubleClick: false,
  useKeys: true,
  flush: true,
  drive: 'datacentre',
  plugPulled: false,
  refreshHz: 60,
}

interface State {
  started: boolean
  settings: Settings
  timeline: Timeline
  start: (holdMs: number) => void
  change: (changes: Partial<Settings>) => void
  reset: () => void
}

const withSettings = (settings: Settings) => ({ settings, timeline: buildTimeline(settings) })

export const useClick = create<State>((set) => ({
  started: false,
  ...withSettings(DEFAULT_SETTINGS),
  start: (holdMs) => set(({ settings }) => ({ started: true, ...withSettings({ ...settings, holdMs }) })),
  change: (changes) => set(({ settings }) => withSettings({ ...settings, ...changes })),
  reset: () => set({ started: false, ...withSettings(DEFAULT_SETTINGS) }),
}))

// Lets the screenshot script and end-to-end tests set up a story without scrolling through it.
if (import.meta.env.DEV) Object.assign(window, { oneClick: useClick })
