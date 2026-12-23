import type { DualGameEvent } from '@/domain/dualEvents'

export const dualCardIds = [
  'villager',
  'wolf',
  'wolf_beauty',
  'wolf_king',
  'hidden_wolf',
  'seer',
  'witch',
  'hunter',
  'elder',
  'crow',
  'gravedigger',
  'sequence_prince',
  'bomb',
  'idiot',
  'old_rogue',
] as const

export type DualCardId = (typeof dualCardIds)[number]
// Compatibility name while the moderator UI still uses “role” terminology.
export type DualRoleId = DualCardId
export type DualPlayerIdentitySlot = 'upper' | 'lower'
export type DualIdentitySlot = DualPlayerIdentitySlot | 'god'
export type DualCamp = 'good' | 'wolf'
/** Outcomes the moderator can end a match with. */
export type DualWinner = DualCamp | 'third-party' | 'draw'
export type DualRoleCategory = 'civilian' | 'divine' | 'wolf'
export type DualAbilityId =
  | 'wolf-team-action'
  | 'self-explode'
  | 'hidden-wolf-action'
  | 'hidden-wolf-learn-role'
  | 'wolf-beauty-charm'
  | 'wolf-beauty-death'
  | 'seer-inspection'
  | 'witch-potions'
  | 'death-shot'
  | 'elder-silence'
  | 'crow-vote-mark'
  | 'gravedigger-inspection'
  | 'sequence-prince-passive'
  | 'bomb-death'
  | 'idiot-passive'
  | 'old-rogue-passive'
export type DualCardLifecycle = 'unknown' | 'dormant' | 'active' | 'pending-death' | 'dead'
export type DualPrintedCardId = DualRoleId | 'copy'
export type DualCardResourceId = 'antidote' | 'poison' | 'shot'

export interface DualCardResourceSpec {
  id: DualCardResourceId
  initial: number
}

export interface DualCardDefinition {
  id: DualCardId
  camp: DualCamp
  defaultCategory: DualRoleCategory
  allowedCategories?: readonly DualRoleCategory[]
  abilityIds: readonly DualAbilityId[]
  resourceSpecs: readonly DualCardResourceSpec[]
  tags: readonly string[]
}

// Compatibility name for components that still describe a card definition as a role.
export type DualRoleDefinition = DualCardDefinition

export interface DualCardInstance {
  id: string
  definitionId: DualCardId
  seat: number
  slot: DualIdentitySlot
  lifecycle: DualCardLifecycle
  resources: Partial<Record<DualCardResourceSpec['id'], number>>
  statuses: DualCardStatus[]
}

export type DualCardStatus =
  | { type: 'hidden-wolf-learned-role'; learnedRoleId: DualCardId }
  | { type: 'silenced'; untilRound: number }

export interface DualMatchVariantDraft {
  goldBabyLimit: number
  wolfPiercing: boolean
  seerRevealsRole: boolean
  rolePriorityEnabled: boolean
  rolePriority: DualRoleId[]
  witchFirstNightSelfSave: boolean
  witchLaterSelfSave: boolean
  witchCanUseBothPotions: boolean
  /** When both are due at dawn, settle the bomb before the shots of cards that died at night. */
  bombBeforeDawnShots: boolean
  /** Whether a card killed by the bomb may still use its death skill (shot, charm link). */
  bombDeathAllowsSkills: boolean | null
  sheriffElection: boolean
  /** When seats 2–7 all run, nobody can vote: hold the speeches anyway, or announce it at once. */
  sheriffSpeechesWhenAllRun: boolean
  /**
   * A gun card attacked on one night and poisoned on a later one, before the first night was
   * settled: may it still shoot? Being attacked and poisoned on the same night never allows it.
   */
  laterNightPoisonAllowsShot: boolean
  /** Whether a silence still applies the next day when the election was cut short. */
  silenceCarriesOver: boolean
  /** Whether Wolf Beauty may charm the same player on two consecutive nights. */
  wolfBeautyMayRepeatCharm: boolean
  /** Whether a hunter or wolf king who dies with Wolf Beauty through her charm may still shoot. */
  charmDeathAllowsShot: boolean
}

export interface DualMatchVariants extends Omit<DualMatchVariantDraft, 'bombDeathAllowsSkills'> {
  bombDeathAllowsSkills: boolean
}

export interface DualGameConfig {
  schemaVersion: 1
  rulesetId: 'dual-first-13'
  boardPresetId: 'first-fixed-13' | null
  participantCount: number
  seatCount: number
  identityCount: number
  cardCounts: Record<DualCardId, number>
  variants: DualMatchVariants
}

export const confirmMatchVariants = (draft: DualMatchVariantDraft): DualMatchVariants => {
  if (draft.bombDeathAllowsSkills === null) {
    throw new Error('bombDeathAllowsSkills must be selected before confirming a match')
  }
  return { ...draft, bombDeathAllowsSkills: draft.bombDeathAllowsSkills }
}

export interface DualSeatAssignment {
  upper: DualRoleId | null
  lower: DualRoleId | null
}

export interface ActiveIdentity {
  slot: DualIdentitySlot
  roleId: DualRoleId
}

export const dualGameSteps = [
  'night-intro',
  'gold-babies',
  'wolves',
  'wolf-beauty-charm',
  'seer',
  'seer-result',
  'witch-info',
  'witch-save',
  'witch-poison',
  'hunter-check',
  'wolf-king-check',
  'elder',
  'hidden-wolf-action',
  'crow',
  'gravedigger',
  'sequence-prince',
  'bomb',
  'idiot',
  'old-rogue',
  'hidden-wolf-learn',
  'night-resolve',
  'sheriff-election',
  'death-shot',
  'sheriff-transfer',
  'dawn',
  'dawn-shots',
  'bomb-resolve',
  'day-speech',
  'old-rogue-resolve',
  'day-vote',
  'vote-result',
  'sequence-prince-decision',
  'idiot-reveal',
  'day-result',
  'game-over',
] as const

export type DualGameStep = (typeof dualGameSteps)[number]

export interface DualSelections {
  wolfTarget: number | null
  wolfTargetIdentityKey: string | null
  seerTarget: number | null
  seerTargetIdentityKey: string | null
  elderTarget: number | null
  elderTargetIdentityKey: string | null
  hiddenWolfTarget: number | null
  hiddenWolfTargetIdentityKey: string | null
  hiddenWolfLearnTarget: number | null
  hiddenWolfLearnTargetIdentityKey: string | null
  wolfBeautyCharmTarget: number | null
  wolfBeautyCharmTargetIdentityKey: string | null
  crowTarget: number | null
  crowTargetIdentityKey: string | null
  witchSave: boolean | null
  witchSaveTargetIdentityKey: string | null
  witchPoisonTarget: number | null
  witchPoisonTargetIdentityKey: string | null
  exileTarget: number | null
  exileTargetIdentityKey: string | null
  exileVoterSeats: number[]
}

export interface DualIdentityDeath {
  seat: number
  slot: DualIdentitySlot
  roleId: DualRoleId
  source: 'wolf' | 'poison' | 'exile' | 'shot' | 'bomb' | 'charm' | 'admin'
  /** The night this death belongs to, when several nights were settled together. */
  night?: number
}

export interface DualGameResult {
  winner: DualWinner | 'ongoing'
  reason: DualGameResultReason
  rounds: number
  events: DualGameEvent[]
}

export type DualGameResultReason =
  | { code: 'manual-mock-complete' }
  | { code: 'moderator-decision' }
  | {
      code: 'all-wolves-dead'
      effectType: 'wolf-attack' | 'poison' | 'exile' | 'shot' | 'bomb' | 'charm' | 'self-explode'
    }
  | {
      code: 'all-gold-babies-dead'
      effectType: 'wolf-attack' | 'poison' | 'exile' | 'shot' | 'bomb' | 'charm'
    }
  | {
      code: 'simultaneous-victory'
      effectType: 'wolf-attack' | 'poison' | 'exile' | 'shot' | 'bomb' | 'charm'
    }
  | { code: 'admin-all-wolves-dead' }
  | { code: 'admin-no-gold-baby-alive' }

/**
 * The first victory condition reached. Later candidates never replace it, even when the
 * moderator keeps the match going past this point.
 */
export interface DualDecisiveVictory {
  eventId: string
  winner: DualCamp | 'draw'
  reason: DualGameResultReason
}

export const dualIdentityKey = (seat: number, slot: DualIdentitySlot) => `${seat}:${slot}`

export const dualCardInstanceId = (seat: number, slot: DualIdentitySlot) =>
  `dual-card:${dualIdentityKey(seat, slot)}`

export const participantIdentityCount = (participantCount: number) => participantCount * 2 - 1

export const participantSeatCount = (participantCount: number) => participantCount - 1
