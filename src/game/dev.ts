// Developer mode: freeze/step the simulation, fly a free camera and toggle debug views.
import { create } from 'zustand'
import { runtime } from './state'
import type { FocusTrace } from './interactions'

/** Written by the player, sampled by the panel without a React update every frame. */
export const focusTrace: FocusTrace = { fx: 0, fz: 0, checks: [] }

/** Optional geometry requested by the comparison view, independent of selection. */
export const focusGuides = { targetId: null as string | null, all: false }

export interface DevState {
  open: boolean
  paused: boolean
  freeCam: boolean
  /** In free view, turn sprites toward the camera instead of keeping them flat to the game camera. */
  faceCamera: boolean
  colliders: boolean
  interactions: boolean
  lights: boolean
  shadowFrustum: boolean
  wireframe: boolean
  postFx: boolean
  /** Drive the time of day from the slider instead of the day/night toggle. */
  manualTime: boolean
  time: number
  set: (patch: Partial<Omit<DevState, 'set' | 'toggle' | 'step'>>) => void
  toggle: (key: 'open' | 'paused' | 'freeCam' | 'faceCamera' | 'colliders' | 'interactions' | 'lights' | 'shadowFrustum' | 'wireframe' | 'postFx') => void
  /** Advance a paused simulation by one 60 Hz frame. */
  step: () => void
}

export const useDev = create<DevState>((set, get) => ({
  open: false,
  paused: false,
  freeCam: false,
  faceCamera: false,
  colliders: false,
  interactions: false,
  lights: false,
  shadowFrustum: false,
  wireframe: false,
  postFx: true,
  manualTime: false,
  time: 0,
  set: (patch) => set(patch),
  toggle: (key) => {
    const next = !get()[key]
    if (key === 'interactions' || key === 'open') focusTrace.checks.length = 0
    // Closing the panel restores normal play.
    if (key === 'open' && !next) {
      set({ open: false, paused: false, freeCam: false, faceCamera: false, interactions: false, wireframe: false, postFx: true, manualTime: false })
      return
    }
    if (key === 'faceCamera' && next) set({ freeCam: true })
    set({ [key]: next } as Partial<DevState>)
  },
  step: () => {
    if (!get().paused) set({ paused: true })
    runtime.stepFrames++
  },
}))
