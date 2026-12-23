import type {
  DualCamp,
  DualCardId,
  DualCardResourceId,
  DualGameResultReason,
  DualIdentitySlot,
  DualWinner,
} from '@/domain/dualGame'
import type { DualDeathCause } from '@/domain/dualDeathSkills'
import type { DualSheriffElectedReason, DualSheriffLostReason } from '@/domain/dualSheriffElection'
import type { DualVoteCount, DualVoteRecord } from '@/domain/dualVoting'

export type DualGameEventPhase = 'setup' | 'night' | 'day' | 'result' | 'admin'

export interface DualEventResourceConsumption {
  identityId: string
  resourceId: DualCardResourceId
  amount: number
}

export interface DualGameEventPayloadMap {
  'identities-registered': { cardId: DualCardId; identityIds: string[] }
  'identity-registration-completed': {
    participantCount: number
    identityCount: number
    goldBabySeats: number[]
    autofilledVillagers: boolean
  }
  'gold-babies-confirmed': { seats: number[] }
  'wolf-targeted': {
    actorIdentityIds: string[]
    targetIdentityId: string
    /** The lower card killed together with the target when the moderator chose to pierce. */
    piercedIdentityId?: string
    effectId: string
    settlementWindowId: string
  }
  'wolf-passed': {
    actorIdentityIds: string[]
    reason: 'chosen' | 'no-active-wolf'
    settlementWindowId: string
  }
  'seer-inspected': {
    actorIdentityIds: string[]
    targetIdentityId: string
    resultCamp: DualCamp
  }
  'elder-targeted': {
    actorIdentityIds: string[]
    targetIdentityId: string
    targetSeat: number
    appliesOnRound: number
  }
  'hidden-wolf-targeted': {
    actorIdentityIds: string[]
    targetIdentityId: string
    effectId: string
    settlementWindowId: string
  }
  'hidden-wolf-passed': {
    actorIdentityIds: string[]
    reason: 'chosen' | 'not-carrying'
    settlementWindowId: string
  }
  'hidden-wolf-learned': {
    actorIdentityIds: string[]
    targetIdentityId: string | null
    learnedCardId: DualCardId | null
  }
  'wolf-beauty-charmed': {
    actorIdentityIds: string[]
    targetIdentityId: string | null
  }
  'wolf-beauty-linked': {
    actorIdentityId: string
    targetIdentityId: string | null
    status: 'queued' | 'immune' | 'unavailable' | 'no-target' | 'self' | 'suppressed'
    effectId: string | null
    settlementWindowId: string
  }
  'crow-targeted': {
    actorIdentityIds: string[]
    targetIdentityId: string
    targetSeat: number
    bonusVotes: number
    appliesOnRound: number
  }
  'gravedigger-inspected': {
    actorIdentityIds: string[]
    targetIdentityId: string | null
    resultCamp: DualCamp | null
  }
  'antidote-used': {
    actorIdentityIds: string[]
    targetIdentityId: string
    effectId: string
    settlementWindowId: string
    resourceConsumptions: DualEventResourceConsumption[]
  }
  'antidote-skipped': { actorIdentityIds: string[] }
  'poison-used': {
    actorIdentityIds: string[]
    targetIdentityId: string
    effectId: string
    settlementWindowId: string
    resourceConsumptions: DualEventResourceConsumption[]
  }
  'poison-skipped': { actorIdentityIds: string[] }
  'role-status-confirmed': { cardId: DualCardId; actorIdentityIds: string[] }
  'inactive-role-skipped': { cardId: DualCardId }
  'night-step-confirmed': {
    stepId: string
    actorIdentityIds: string[]
    active: boolean
  }
  'settlement-effect-resolved': {
    effectType: 'wolf-attack' | 'poison' | 'exile' | 'shot' | 'bomb' | 'charm'
    /** `dying-earlier`: the card already dies on an earlier night. `no-effect`: it was dead. */
    status: 'prevented' | 'pending-death' | 'additional-cause' | 'dying-earlier' | 'no-effect'
    /** The night of this effect, when several nights were settled together. */
    night?: number
    targetIdentityIds: string[]
    transitionedIdentityIds: string[]
    effectId: string
    settlementWindowId: string
    deathCauses: DualDeathCause[]
    resourceConsumptions: DualEventResourceConsumption[]
  }
  'victory-candidate': {
    winner: DualCamp | 'draw'
    reason: DualGameResultReason
    targetIdentityIds: string[]
    decidingEffectId: string
    settlementWindowId: string
  }
  'victory-decision': {
    decision: 'continue'
    winner: DualCamp | 'draw'
    reason: DualGameResultReason
    targetIdentityIds: string[]
    decidingEffectId: string
    settlementWindowId: string
  }
  'settlement-closed': {
    phase: 'night' | 'day' | 'admin'
    deadIdentityIds: string[]
    settlementWindowId: string
  }
  'sheriff-candidates-recorded': { identityIds: string[] }
  'sheriff-candidates-withdrawn': { identityIds: string[] }
  'sheriff-vote-recorded': DualVoteCount
  'sheriff-decided': {
    decision: 'elected' | 'lost'
    /** Missing in matches saved before the election process was recorded. */
    reason?: DualSheriffElectedReason | DualSheriffLostReason
    targetIdentityId: string | null
  }
  'sheriff-transferred': {
    decision: 'transferred' | 'destroyed'
    sourceIdentityId: string
    targetIdentityId: string | null
  }
  'death-shot-decided': {
    actorIdentityId: string
    cardId: 'hunter' | 'wolf_king'
    targetIdentityId: string | null
    effectId: string | null
    settlementWindowId: string
    resourceConsumptions: DualEventResourceConsumption[]
  }
  'dawn-announced': {
    deadIdentityIds: string[]
    /** Set when several nights are announced on one morning, each with an event of its own. */
    night?: number
    lastWords?: boolean
  }
  'day-vote-recorded': DualVoteRecord
  'exile-targeted': {
    targetIdentityId: string
    votes: number
    effectId: string
    settlementWindowId: string
  }
  'exile-tied': {
    tiedIdentityIds: string[]
    attempt: 1 | 2
    decision: 'revote' | 'no-exile'
  }
  'sequence-prince-decided': {
    actorIdentityIds: string[]
    decision: 'revote' | 'keep-result'
    /** Empty when nobody received a vote; several cards when the vote was tied. */
    originalTargetIdentityIds: string[]
  }
  'idiot-reveal-decided': {
    actorIdentityId: string
    decision: 'reveal' | 'accept-exile'
    exileEffectId: string
  }
  'bomb-scheduled': {
    actorIdentityId: string
    voterSeats: number[]
    detonatesOnRound: number
  }
  'bomb-detonated': {
    actorIdentityId: string
    targetIdentityIds: string[]
    voterSeats: number[]
    effectId: string
    settlementWindowId: string
  }
  'self-exploded': {
    actorIdentityId: string
    during: 'sheriff-election' | 'day-speech'
    /** The seat the exploding wolf suggests as tonight's target; null when it names nobody. */
    knifeHintSeat: number | null
  }
  'silence-carried-over': {
    seats: number[]
    appliesOnRound: number
  }
  'old-rogue-postponed': {
    actorIdentityId: string
    cause: 'poison' | 'shot'
    diesAfterSpeechOnRound: number
  }
  'old-rogue-delayed': {
    actorIdentityId: string
    cause: 'poison' | 'shot'
    diesAfterSpeechOnRound: number
  }
  'game-completed': {
    winner: DualWinner
    reason: DualGameResultReason
  }
  'mock-completed': Record<string, never>
  'admin-identity-updated': {
    identityId: string
    slot: DualIdentitySlot
    previousCardId: DualCardId | null
    cardId: DualCardId
    alive: boolean
    /** The moderator's answer for a card with a death skill; null when it does not apply. */
    deathSkillAllowed: boolean | null
  }
}

export type DualGameEventType = keyof DualGameEventPayloadMap

interface BaseDualGameEvent {
  id: string
  round: number
  phase: DualGameEventPhase
  createdOrder: number
}

export type DualGameEvent = {
  [Type in DualGameEventType]: BaseDualGameEvent & {
    type: Type
    payload: DualGameEventPayloadMap[Type]
  }
}[DualGameEventType]

export type NewDualGameEvent<Type extends DualGameEventType> = {
  type: Type
  phase: DualGameEventPhase
  payload: DualGameEventPayloadMap[Type]
}
