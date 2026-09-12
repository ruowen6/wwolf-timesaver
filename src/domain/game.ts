export type RoleId = 'wolf' | 'seer' | 'witch' | 'hunter' | 'villager'
export type CampId = 'wolf' | 'good'
export type VictoryMode = 'edge' | 'city'

export interface RoleDefinition {
  id: RoleId
  name: string
  camp: CampId
  count: number
  symbol: string
  description: string
}

export interface DemoBoard {
  id: string
  name: string
  playerCount: number
  description: string
  roles: RoleDefinition[]
}

export interface LocalRules {
  witchFirstNightSelfSave: boolean
  witchLaterSelfSave: boolean
  witchDoublePotion: boolean
  hunterCanShootWhenPoisoned: boolean
  victoryMode: VictoryMode
}

export interface GameConfig {
  boardId: string
  rules: LocalRules
}

export interface DemoSelections {
  wolfTarget: number | null
  seerTarget: number | null
  seerResultRevealed: boolean
  witchSave: boolean | null
  witchPoison: boolean | null
  witchPoisonTarget: number | null
  exileTarget: number | null
}

export type DemoStep =
  | 'night-intro'
  | 'wolves'
  | 'seer'
  | 'seer-result'
  | 'witch-info'
  | 'witch-antidote'
  | 'witch-poison'
  | 'hunter-check'
  | 'night-resolve'
  | 'dawn'
  | 'day-exile'
  | 'day-result'
  | 'next-night'

export interface DemoEvent {
  id: string
  label: string
  detail: string
  tone: 'night' | 'day' | 'result'
}

export interface DemoResult {
  winner: CampId
  reason: string
  rounds: number
  events: DemoEvent[]
}

export interface SeatView {
  number: number
  assignedRole?: RoleId
  dead?: boolean
  unavailableReason?: string
}

export const seatNumbers = (count: number): number[] =>
  Array.from({ length: count }, (_, index) => index + 1)
