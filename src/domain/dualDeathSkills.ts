export type DualDeathCause =
  | 'wolf-attack'
  | 'exile'
  | 'poison'
  | 'shot'
  | 'charm'
  | 'bomb'
  | 'knight-duel'
  | 'self-explode'
  | 'admin-forced'

export type DualShotSkill = 'hunter' | 'wolf-king' | 'white-wolf-king'

export interface DualShotTargetCandidate {
  identityKey: string
  lifecycle: 'unknown' | 'dormant' | 'active' | 'pending-death' | 'dead'
}

/** A gun death skill is optional even after the identity becomes eligible to shoot. */
export const canSkipShot = true

/** Only identities that are currently active are valid gun targets. */
export const legalShotTargetKeys = (candidates: DualShotTargetCandidate[]): string[] =>
  candidates
    .filter((candidate) => candidate.lifecycle === 'active')
    .map((candidate) => candidate.identityKey)

export interface DualShotTriggerContext {
  skill: DualShotSkill
  causes: DualDeathCause[]
  bombAllowsShot: boolean
  charmAllowsShot: boolean
  adminAllowsShot: boolean | null
}

/**
 * Determines whether a gun-style death skill may trigger for one identity death.
 * All contributing causes are considered; poison always suppresses the trigger.
 */
export const canTriggerShotSkill = ({
  skill,
  causes,
  bombAllowsShot,
  charmAllowsShot,
  adminAllowsShot,
}: DualShotTriggerContext): boolean => {
  const causeSet = new Set(causes)

  if (causeSet.has('admin-forced')) return adminAllowsShot === true
  if (skill === 'white-wolf-king') return causeSet.has('self-explode')
  if (causeSet.has('poison')) return false
  if (causeSet.has('charm') && !charmAllowsShot) return false
  if (causeSet.has('self-explode')) return false
  if (causeSet.has('knight-duel') && skill === 'wolf-king') return false
  if (causeSet.has('bomb')) return bombAllowsShot

  return (
    causeSet.has('wolf-attack') ||
    causeSet.has('exile') ||
    causeSet.has('shot') ||
    causeSet.has('charm')
  )
}
