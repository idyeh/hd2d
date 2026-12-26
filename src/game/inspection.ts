import type { FocusCheck } from './interactions'
import type { Dir } from './world/layout'

export interface Position {
  x: number
  z: number
  facing: Dir
}

// Real positions by the well. Turning in place isolates the facing test.
export const EXAMPLES: Position[] = [
  { x: 11.1, z: 12.52, facing: 'up' },
  { x: 11.1, z: 12.52, facing: 'right' },
  { x: 11.22, z: 12.5, facing: 'up' },
  { x: 11.1, z: 13.25, facing: 'up' },
]

/** Put eligible targets first. Keep registration order for equal scores. */
export function orderedChecks(checks: FocusCheck[]) {
  return [...checks].sort((a, b) => {
    if (a.score !== null && b.score !== null) return a.score - b.score
    if (a.score !== null) return -1
    if (b.score !== null) return 1
    return a.distance - b.distance
  })
}

/** Counterfactual only. Read the live measurements in registration order.
 * Never update the actual focus, prompt, or NPC state from the sliders. */
export function previewFocus(checks: FocusCheck[], minFacing: number, weight: number) {
  let winner: FocusCheck | null = null
  let score = Infinity
  for (const check of checks) {
    if (check.distance > check.target.reach || check.facing < minFacing) continue
    const value = check.distance - weight * check.facing
    if (value < score) {
      winner = check
      score = value
    }
  }
  return winner ? { target: winner.target, score } : null
}
