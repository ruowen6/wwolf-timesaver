import type {
  DualCamp,
  DualCardId,
  DualCardResourceId,
  DualGameResultReason,
  DualIdentitySlot,
} from '@/domain/dualGame'
import type { DualDeathCause } from '@/domain/dualDeathSkills'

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
    status: 'queued' | 'immune' | 'unavailable' | 'no-target'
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
    status: 'prevented' | 'pending-death' | 'additional-cause'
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
    decision: 'continue' | 'accept'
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
  'sheriff-decided': {
    decision: 'elected' | 'lost'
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
  'dawn-announced': { deadIdentityIds: string[] }
  'exile-targeted': {
    targetIdentityId: string
    voterIdentityIds: string[]
    crowBonusApplied: boolean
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
    originalTargetIdentityId: string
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
  'old-rogue-delayed': {
    actorIdentityId: string
    cause: 'poison' | 'shot'
    diesAfterSpeechOnRound: number
  }
  'game-completed': {
    winner: DualCamp | 'draw'
    reason: DualGameResultReason
  }
  'mock-completed': Record<string, never>
  'admin-identity-updated': {
    identityId: string
    slot: DualIdentitySlot
    previousCardId: DualCardId | null
    cardId: DualCardId
    alive: boolean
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
