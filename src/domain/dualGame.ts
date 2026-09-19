export type DualRoleId =
  'villager' | 'wolf' | 'wolf_beauty' | 'wolf_king' | 'seer' | 'witch' | 'hunter' | 'elder'
export type DualPlayerIdentitySlot = 'upper' | 'lower'
export type DualIdentitySlot = DualPlayerIdentitySlot | 'god'
export type DualCamp = 'good' | 'wolf'
export type DualRoleCategory = 'civilian' | 'divine' | 'wolf'

export interface DualRoleDefinition {
  id: DualRoleId
  name: string
  symbol: string
  camp: DualCamp
  category: DualRoleCategory
  description: string
}

export interface DualRules {
  goldBabyLimit: number
  wolfPiercing: boolean
  seerRevealsRole: boolean
  rolePriorityEnabled: boolean
  rolePriority: DualRoleId[]
  witchFirstNightSelfSave: boolean
  witchLaterSelfSave: boolean
}

export interface DualGameConfig {
  participantCount: number
  seatCount: number
  identityCount: number
  roleCounts: Record<DualRoleId, number>
  rules: DualRules
}

export interface DualSeatAssignment {
  upper: DualRoleId | null
  lower: DualRoleId | null
}

export interface ActiveIdentity {
  slot: DualIdentitySlot
  roleId: DualRoleId
}

export type DualGameStep =
  | 'night-intro'
  | 'gold-babies'
  | 'wolves'
  | 'seer'
  | 'seer-result'
  | 'witch-info'
  | 'witch-save'
  | 'witch-poison'
  | 'hunter-check'
  | 'elder'
  | 'night-resolve'
  | 'sheriff-election'
  | 'dawn'
  | 'day-vote'
  | 'day-result'
  | 'game-over'

export interface DualSelections {
  wolfTarget: number | null
  seerTarget: number | null
  witchSave: boolean | null
  witchPoisonTarget: number | null
  exileTarget: number | null
}

export interface DualIdentityDeath {
  seat: number
  slot: DualIdentitySlot
  roleId: DualRoleId
  source: 'wolf' | 'poison' | 'exile' | 'admin'
}

export interface DualGameEvent {
  id: string
  round: number
  phase: 'setup' | 'night' | 'day' | 'result' | 'admin'
  label: string
  detail: string
  kind?:
    | 'identity-sync'
    | 'gold-baby-confirm'
    | 'wolf-target'
    | 'seer-check'
    | 'witch-save'
    | 'witch-poison'
    | 'night-resolve'
    | 'sheriff'
    | 'exile'
    | 'system'
  actorSeats?: number[]
  targetSeats?: number[]
  actorIdentityKeys?: string[]
  targetIdentityKeys?: string[]
  outcome?: string
}

export interface DualGameResult {
  winner: DualCamp | 'draw' | 'ongoing'
  reason: string
  rounds: number
  events: DualGameEvent[]
}

export const dualIdentityKey = (seat: number, slot: DualIdentitySlot) => `${seat}:${slot}`

export const participantIdentityCount = (participantCount: number) => participantCount * 2 - 1

export const participantSeatCount = (participantCount: number) => participantCount - 1
