import { defineStore } from 'pinia'
import type {
  ActiveIdentity,
  DualCardLifecycle,
  DualCardResourceId,
  DualCamp,
  DualGameConfig,
  DualGameResult,
  DualGameResultReason,
  DualGameStep,
  DualIdentityDeath,
  DualIdentitySlot,
  DualPlayerIdentitySlot,
  DualRoleId,
  DualSeatAssignment,
  DualSelections,
} from '@/domain/dualGame'
import { dualIdentityKey } from '@/domain/dualGame'
import { dualRoleById, dualRoleOrder, isGoldBabyCombination } from '@/domain/dualCards'
import type {
  DualGameEvent,
  DualGameEventPayloadMap,
  DualGameEventPhase,
  DualGameEventType,
} from '@/domain/dualEvents'
import {
  defaultDualAssignments,
  defaultDualConfig,
  defaultDualModeratorRole,
} from '@/mocks/dualBoard'
import type {
  DualEffectIntent,
  DualVictoryCandidate,
  SettlementWindow,
} from '@/domain/dualSettlement'
import { firstDualBoardNightOrder, wolfBeautyNightStep } from '@/domain/dualNightOrder'
import { canTriggerShotSkill } from '@/domain/dualDeathSkills'
import {
  acceptSettlementCandidate,
  cloneSettlementWindow,
  closeSettlementWindow as closeWindow,
  continueSettlementAfterCandidate,
  createSettlementWindow,
  currentVictoryCandidate,
  preventSettlementEffect,
  queueFollowUpSettlementEffect,
  queueSettlementEffect,
  resolveNextSettlementEffect,
} from '@/domain/dualSettlement'

interface DualSnapshot {
  assignments: Record<number, DualSeatAssignment>
  moderatorRole: DualRoleId | null
  goldBabyMarkers: number[]
  deadIdentityKeys: string[]
  step: DualGameStep
  round: number
  selections: DualSelections
  nightDeaths: DualIdentityDeath[]
  dayDeaths: DualIdentityDeath[]
  sheriffSeat: number | null
  sheriffIdentityKey: string | null
  sheriffElectionCompleted: boolean
  sheriffTransferFromIdentityKey: string | null
  identityResources: Record<string, Partial<Record<DualCardResourceId, number>>>
  elderLastTargetByIdentity: Record<string, number>
  silencedSeat: number | null
  silencedRound: number | null
  crowLastTargetByIdentity: Record<string, number>
  crowMarkedSeat: number | null
  crowMarkedRound: number | null
  hiddenWolfLearnedRoles: Record<string, DualRoleId>
  wolfBeautyCharmTargets: Record<string, string>
  lastExiledIdentityKey: string | null
  currentDeathShotIdentityKey: string | null
  deferredDawnShotIdentityKeys: string[]
  processedDeathSkillIdentityKeys: string[]
  revealedIdiotIdentityKeys: string[]
  noVoteIdentityKeys: string[]
  sequencePrinceUsed: boolean
  sequencePrinceOfferedRound: number | null
  dayVoteTieCount: number
  dayVoteTieCandidateSeats: number[]
  pendingBomb: PendingBomb | null
  delayedOldRogueDeaths: DelayedOldRogueDeath[]
  settlementReturnStep: DualGameStep | null
  settlementWindow: SettlementWindow | null
  settlementCounter: number
  events: DualGameEvent[]
  eventCounter: number
  result: DualGameResult | null
}

interface PendingBomb {
  sourceIdentityKey: string
  voterSeats: number[]
  detonatesOnRound: number
}

interface DelayedOldRogueDeath {
  identityKey: string
  cause: 'poison' | 'shot'
  diesAfterSpeechOnRound: number
}

interface DualGameState extends DualSnapshot {
  configConfirmed: boolean
  identityConfirmed: boolean
  config: DualGameConfig
  identityRole: DualRoleId
  history: DualSnapshot[]
}

const cloneAssignments = (assignments: Record<number, DualSeatAssignment>) =>
  Object.fromEntries(
    Object.entries(assignments).map(([seat, assignment]) => [Number(seat), { ...assignment }]),
  ) as Record<number, DualSeatAssignment>

const cloneIdentityResources = (
  resources: Record<string, Partial<Record<DualCardResourceId, number>>>,
) =>
  Object.fromEntries(
    Object.entries(resources).map(([identityKey, values]) => [identityKey, { ...values }]),
  ) as Record<string, Partial<Record<DualCardResourceId, number>>>

const cloneConfig = (config: DualGameConfig): DualGameConfig => ({
  ...config,
  cardCounts: { ...config.cardCounts },
  variants: { ...config.variants, rolePriority: [...config.variants.rolePriority] },
})

const cloneEvent = (event: DualGameEvent): DualGameEvent =>
  JSON.parse(JSON.stringify(event)) as DualGameEvent

const cloneResult = (result: DualGameResult): DualGameResult => ({
  ...result,
  reason: { ...result.reason },
  events: result.events.map(cloneEvent),
})

const emptyAssignments = (participantCount: number): Record<number, DualSeatAssignment> =>
  Object.fromEntries(
    Array.from({ length: participantCount - 1 }, (_, index) => [
      index + 2,
      { upper: null, lower: null },
    ]),
  )

const freshSelections = (): DualSelections => ({
  wolfTarget: null,
  wolfTargetIdentityKey: null,
  seerTarget: null,
  seerTargetIdentityKey: null,
  elderTarget: null,
  elderTargetIdentityKey: null,
  hiddenWolfTarget: null,
  hiddenWolfTargetIdentityKey: null,
  hiddenWolfLearnTarget: null,
  hiddenWolfLearnTargetIdentityKey: null,
  wolfBeautyCharmTarget: null,
  wolfBeautyCharmTargetIdentityKey: null,
  crowTarget: null,
  crowTargetIdentityKey: null,
  witchSave: null,
  witchSaveTargetIdentityKey: null,
  witchPoisonTarget: null,
  witchPoisonTargetIdentityKey: null,
  exileTarget: null,
  exileTargetIdentityKey: null,
  exileVoterSeats: [],
})

const fixedNightStepToGameStep: Record<string, DualGameStep> = {
  elder: 'elder',
  'wolf-team': 'wolves',
  'wolf-beauty-charm': 'wolf-beauty-charm',
  'hidden-wolf-action': 'hidden-wolf-action',
  witch: 'witch-info',
  'hunter-status': 'hunter-check',
  'wolf-king-status': 'wolf-king-check',
  crow: 'crow',
  gravedigger: 'gravedigger',
  sequence_prince: 'sequence-prince',
  bomb: 'bomb',
  idiot: 'idiot',
  old_rogue: 'old-rogue',
  'hidden-wolf-learn': 'hidden-wolf-learn',
  seer: 'seer',
}

const usesFirstBoardNightFlow = (state: DualGameState) =>
  ['wolf_beauty', 'hidden_wolf', 'crow', 'gravedigger', 'sequence_prince', 'bomb', 'idiot', 'old_rogue'].some(
    (roleId) => state.config.cardCounts[roleId as DualRoleId] > 0,
  )

const initialState = (): DualGameState => ({
  configConfirmed: false,
  identityConfirmed: false,
  config: cloneConfig(defaultDualConfig),
  assignments: emptyAssignments(defaultDualConfig.participantCount),
  moderatorRole: null,
  goldBabyMarkers: [],
  identityRole: 'wolf',
  deadIdentityKeys: [],
  step: 'night-intro',
  round: 1,
  selections: freshSelections(),
  nightDeaths: [],
  dayDeaths: [],
  sheriffSeat: null,
  sheriffIdentityKey: null,
  sheriffElectionCompleted: false,
  sheriffTransferFromIdentityKey: null,
  identityResources: {},
  elderLastTargetByIdentity: {},
  silencedSeat: null,
  silencedRound: null,
  crowLastTargetByIdentity: {},
  crowMarkedSeat: null,
  crowMarkedRound: null,
  hiddenWolfLearnedRoles: {},
  wolfBeautyCharmTargets: {},
  lastExiledIdentityKey: null,
  currentDeathShotIdentityKey: null,
  deferredDawnShotIdentityKeys: [],
  processedDeathSkillIdentityKeys: [],
  revealedIdiotIdentityKeys: [],
  noVoteIdentityKeys: [],
  sequencePrinceUsed: false,
  sequencePrinceOfferedRound: null,
  dayVoteTieCount: 0,
  dayVoteTieCandidateSeats: [],
  pendingBomb: null,
  delayedOldRogueDeaths: [],
  settlementReturnStep: null,
  settlementWindow: null,
  settlementCounter: 0,
  events: [],
  eventCounter: 0,
  result: null,
  history: [],
})

const activeIdentity = (
  state: Pick<
    DualGameState,
    'assignments' | 'moderatorRole' | 'deadIdentityKeys' | 'identityConfirmed' | 'settlementWindow'
  >,
  seat: number,
): ActiveIdentity | null => {
  const pendingIdentityKeys =
    state.settlementWindow && state.settlementWindow.status !== 'closed'
      ? state.settlementWindow.pendingDeaths
          .map((death) => death.identityKey)
          .filter((identityKey) => !state.settlementWindow!.committedIdentityKeys.includes(identityKey))
      : []
  if (seat === 1) {
    const godKey = dualIdentityKey(1, 'god')
    if (
      !state.moderatorRole ||
      state.deadIdentityKeys.includes(godKey) ||
      pendingIdentityKeys.includes(godKey)
    ) {
      return null
    }
    return { slot: 'god', roleId: state.moderatorRole }
  }
  const assignment = state.assignments[seat]
  if (!assignment) return null
  if (!assignment.upper && !state.identityConfirmed) return null
  const upperKey = dualIdentityKey(seat, 'upper')
  if (pendingIdentityKeys.includes(upperKey)) return null
  if (assignment.upper && !state.deadIdentityKeys.includes(upperKey)) {
    return { slot: 'upper', roleId: assignment.upper }
  }
  const lowerKey = dualIdentityKey(seat, 'lower')
  if (pendingIdentityKeys.includes(lowerKey)) return null
  if (assignment.lower && !state.deadIdentityKeys.includes(lowerKey)) {
    return { slot: 'lower', roleId: assignment.lower }
  }
  return null
}

const targetIdentityKey = (state: DualGameState, seat: number) => {
  const identity = activeIdentity(state, seat)
  if (identity) return dualIdentityKey(seat, identity.slot)
  if (seat === 1 && !state.identityConfirmed) return dualIdentityKey(1, 'god')
  if (!state.identityConfirmed && state.assignments[seat]) return dualIdentityKey(seat, 'upper')
  return null
}

const allSeatsFor = (state: DualGameState) => [1, ...Object.keys(state.assignments).map(Number)]

const activeSeatsForRole = (state: DualGameState, roleId: DualRoleId) =>
  allSeatsFor(state).filter((seat) => activeIdentity(state, seat)?.roleId === roleId)

const roleIsActive = (state: DualGameState, roleId: DualRoleId) =>
  activeSeatsForRole(state, roleId).length > 0

const hasLivingNonHiddenWolfIdentity = (state: DualGameState) => {
  const isLivingWolf = (identityKey: string, roleId: DualRoleId | null) =>
    Boolean(
      roleId &&
      roleId !== 'hidden_wolf' &&
      dualRoleById[roleId].camp === 'wolf' &&
      !state.deadIdentityKeys.includes(identityKey),
    )
  if (isLivingWolf(dualIdentityKey(1, 'god'), state.moderatorRole)) return true
  return Object.entries(state.assignments).some(([seatValue, assignment]) => {
    const seat = Number(seatValue)
    return (
      isLivingWolf(dualIdentityKey(seat, 'upper'), assignment.upper) ||
      isLivingWolf(dualIdentityKey(seat, 'lower'), assignment.lower)
    )
  })
}

const activeWolfSeatsFor = (state: DualGameState) =>
  allSeatsFor(state).filter((seat) => {
    const identity = activeIdentity(state, seat)
    return identity
      ? dualRoleById[identity.roleId].defaultCategory === 'wolf' &&
          identity.roleId !== 'hidden_wolf'
      : false
  })

const wolfRoleIsActive = (state: DualGameState) => activeWolfSeatsFor(state).length > 0

const hiddenWolfCanCarryFor = (state: DualGameState) =>
  activeSeatsForRole(state, 'hidden_wolf').length > 0 && !hasLivingNonHiddenWolfIdentity(state)

const derivedGoldBabySeats = (state: DualGameState) =>
  Object.entries(state.assignments)
    .filter(([, assignment]) => {
      if (!assignment.upper || !assignment.lower) return false
      return isGoldBabyCombination(assignment.upper, assignment.lower)
    })
    .map(([seat]) => Number(seat))

const sameSeatSet = (first: number[], second: number[]) =>
  first.length === second.length && first.every((seat) => second.includes(seat))

const wolfIdentityKeys = (state: DualGameState) => [
  ...(state.moderatorRole && dualRoleById[state.moderatorRole].defaultCategory === 'wolf'
    ? [dualIdentityKey(1, 'god')]
    : []),
  ...Object.entries(state.assignments).flatMap(([seatValue, assignment]) => {
    const seat = Number(seatValue)
    const keys: string[] = []
    if (assignment.upper && dualRoleById[assignment.upper].defaultCategory === 'wolf') {
      keys.push(dualIdentityKey(seat, 'upper'))
    }
    if (assignment.lower && dualRoleById[assignment.lower].defaultCategory === 'wolf') {
      keys.push(dualIdentityKey(seat, 'lower'))
    }
    return keys
  }),
]

const assignmentCount = (state: DualGameState, roleId: DualRoleId) => {
  const playerCount = Object.values(state.assignments).reduce(
    (total, assignment) =>
      total + Number(assignment.upper === roleId) + Number(assignment.lower === roleId),
    0,
  )
  return playerCount + Number(state.moderatorRole === roleId)
}

const fixedNightStepIsIncluded = (
  state: DualGameState,
  definition: (typeof firstDualBoardNightOrder)[number],
) => {
  if (definition.roleIds.every((roleId) => state.config.cardCounts[roleId] === 0)) return false
  const needsRegistration = definition.roleIds.some(
    (roleId) => assignmentCount(state, roleId) !== state.config.cardCounts[roleId],
  )
  if (definition.firstNightOnly && state.round > 1) return false
  if (definition.startsAfterFirstNight && state.round === 1 && !needsRegistration) return false
  if (definition.conditional === 'precise-identity-information') {
    return state.config.variants.seerRevealsRole
  }
  return true
}

const nightOrderFor = (state: DualGameState) =>
  state.config.cardCounts.wolf_beauty > 0
    ? [
        ...firstDualBoardNightOrder.slice(0, 2),
        wolfBeautyNightStep,
        ...firstDualBoardNightOrder.slice(2),
      ]
    : firstDualBoardNightOrder

const nextFixedNightStepFor = (state: DualGameState, afterStepId: string | null): DualGameStep => {
  const nightOrder = nightOrderFor(state)
  const currentIndex = afterStepId
    ? nightOrder.findIndex((step) => step.id === afterStepId)
    : -1
  const definition = nightOrder
    .slice(currentIndex + 1)
    .find((step) => fixedNightStepIsIncluded(state, step))
  return definition ? fixedNightStepToGameStep[definition.id]! : 'night-resolve'
}

const identityKeysForRole = (state: DualGameState, roleId: DualRoleId) => [
  ...(state.moderatorRole === roleId ? [dualIdentityKey(1, 'god')] : []),
  ...Object.entries(state.assignments).flatMap(([seatValue, assignment]) => {
    const seat = Number(seatValue)
    const keys: string[] = []
    if (assignment.upper === roleId) keys.push(dualIdentityKey(seat, 'upper'))
    if (assignment.lower === roleId) keys.push(dualIdentityKey(seat, 'lower'))
    return keys
  }),
]

const activeIdentityKeysForRole = (state: DualGameState, roleId: DualRoleId) =>
  activeSeatsForRole(state, roleId).flatMap((seat) => {
    const identity = activeIdentity(state, seat)
    return identity ? [dualIdentityKey(seat, identity.slot)] : []
  })

const identityResourceAmount = (
  state: Pick<DualGameState, 'identityResources'>,
  identityKey: string,
  resourceId: DualCardResourceId,
) => state.identityResources[identityKey]?.[resourceId] ?? 0

const activeResourceIdentityKeyFor = (
  state: DualGameState,
  roleId: DualRoleId,
  resourceId: DualCardResourceId,
) =>
  activeIdentityKeysForRole(state, roleId).find(
    (identityKey) => identityResourceAmount(state, identityKey, resourceId) > 0,
  ) ?? null

const reconcileIdentityResources = (state: DualGameState) => {
  const next: Record<string, Partial<Record<DualCardResourceId, number>>> = {}
  const add = (identityKey: string, roleId: DualRoleId) => {
    const current = state.identityResources[identityKey] ?? {}
    next[identityKey] = Object.fromEntries(
      dualRoleById[roleId].resourceSpecs.map((spec) => [spec.id, current[spec.id] ?? spec.initial]),
    )
  }
  if (state.moderatorRole) add(dualIdentityKey(1, 'god'), state.moderatorRole)
  for (const [seatValue, assignment] of Object.entries(state.assignments)) {
    const seat = Number(seatValue)
    if (assignment.upper) add(dualIdentityKey(seat, 'upper'), assignment.upper)
    if (assignment.lower) add(dualIdentityKey(seat, 'lower'), assignment.lower)
  }
  state.identityResources = next
}

const activeWolfIdentityKeysFor = (state: DualGameState) =>
  activeWolfSeatsFor(state).flatMap((seat) => {
    const identity = activeIdentity(state, seat)
    return identity ? [dualIdentityKey(seat, identity.slot)] : []
  })

const parseIdentityKey = (key: string): { seat: number; slot: DualIdentitySlot } | null => {
  const [seatValue, slotValue] = key.split(':')
  const seat = Number(seatValue)
  if (
    !Number.isInteger(seat) ||
    (slotValue !== 'upper' && slotValue !== 'lower' && slotValue !== 'god') ||
    (slotValue === 'god' && seat !== 1) ||
    (slotValue !== 'god' && seat === 1)
  )
    return null
  return { seat, slot: slotValue }
}

const roleIdForIdentityKey = (state: DualGameState, identityKey: string): DualRoleId | null => {
  const identity = parseIdentityKey(identityKey)
  if (!identity) return null
  return identity.slot === 'god'
    ? state.moderatorRole
    : (state.assignments[identity.seat]?.[identity.slot] ?? null)
}

const settlementViewStepFor = (state: DualGameState): DualGameStep => {
  if (state.settlementWindow?.phase === 'night') return 'night-resolve'
  if (state.settlementWindow?.id.startsWith('settlement-dawn-shot-')) return 'dawn-shots'
  if (state.settlementWindow?.effects.some((effect) => effect.id.includes(':bomb'))) {
    return 'bomb-resolve'
  }
  if (state.settlementWindow?.effects.some((effect) => effect.id.includes(':old-rogue'))) {
    return 'old-rogue-resolve'
  }
  return 'day-result'
}

const eligibleDeathShotIdentityKeysFor = (state: DualGameState): string[] => {
  if (!state.settlementWindow) return []
  const eligible: string[] = []
  const deaths = [...state.settlementWindow.pendingDeaths].sort(
    (first, second) => first.firstDeathOrder - second.firstDeathOrder,
  )
  for (const death of deaths) {
    if (
      state.processedDeathSkillIdentityKeys.includes(death.identityKey) ||
      state.settlementWindow.committedIdentityKeys.includes(death.identityKey)
    ) {
      continue
    }
    const roleId = roleIdForIdentityKey(state, death.identityKey)
    if (roleId !== 'hunter' && roleId !== 'wolf_king') continue
    if (identityResourceAmount(state, death.identityKey, 'shot') <= 0) continue
    if (
      canTriggerShotSkill({
        skill: roleId === 'hunter' ? 'hunter' : 'wolf-king',
        causes: death.causes,
        bombAllowsShot: state.config.variants.bombDeathAllowsShot,
        adminAllowsShot: null,
      })
    ) {
      eligible.push(death.identityKey)
    }
  }
  return eligible
}

const nextDeathShotIdentityKeyFor = (state: DualGameState): string | null =>
  eligibleDeathShotIdentityKeysFor(state)[0] ?? null

const nextWolfBeautyDeathIdentityKeyFor = (state: DualGameState): string | null => {
  if (!state.settlementWindow) return null
  return (
    [...state.settlementWindow.pendingDeaths]
      .sort((first, second) => first.firstDeathOrder - second.firstDeathOrder)
      .find(
        (death) =>
          roleIdForIdentityKey(state, death.identityKey) === 'wolf_beauty' &&
          !state.processedDeathSkillIdentityKeys.includes(death.identityKey) &&
          !state.settlementWindow!.committedIdentityKeys.includes(death.identityKey) &&
          !death.causes.includes('charm') &&
          !death.causes.includes('knight-duel'),
      )?.identityKey ?? null
  )
}

const identityValidationErrors = (state: DualGameState) => {
  const errors: string[] = []
  for (const roleId of dualRoleOrder) {
    const actual = assignmentCount(state, roleId)
    const expected = state.config.cardCounts[roleId]
    if (actual !== expected) {
      errors.push(`${roleId} identity count is ${actual}/${expected}`)
    }
  }
  if (!state.moderatorRole) errors.push('还没有登记 1 号上帝身份牌')
  if (wolfIdentityKeys(state).length === 0) {
    errors.push('牌池中至少需要一张狼人阵营身份')
  }
  const babies = derivedGoldBabySeats(state)
  if (state.goldBabyMarkers.length === 0) {
    errors.push('还没有在首夜确认金宝宝玩家')
  } else if (!sameSeatSet(babies, state.goldBabyMarkers)) {
    errors.push(
      `金宝宝标记与身份登记不一致：已标记 ${state.goldBabyMarkers.join('、')} 号，按身份应为 ${babies.join('、') || '无'}`,
    )
  }
  if (babies.length === 0) errors.push('本局没有金宝宝，需要重新抽牌')
  if (babies.length > state.config.variants.goldBabyLimit) {
    errors.push(`gold baby count ${babies.length} exceeds ${state.config.variants.goldBabyLimit}`)
  }
  if (state.config.variants.rolePriorityEnabled) {
    const rank = new Map(state.config.variants.rolePriority.map((roleId, index) => [roleId, index]))
    for (const [seatValue, assignment] of Object.entries(state.assignments)) {
      if (
        assignment.upper &&
        assignment.lower &&
        (rank.get(assignment.upper) ?? 0) > (rank.get(assignment.lower) ?? 0)
      ) {
        errors.push(`${seatValue} 号上下牌不符合已启用的身份优先级`)
      }
    }
  }
  return errors
}

const victoryConditions = (state: DualGameState, deadIdentityKeys: string[]) => {
  const wolves = wolfIdentityKeys(state)
  const good = wolves.length > 0 && wolves.every((key) => deadIdentityKeys.includes(key))
  const babies = derivedGoldBabySeats(state)
  const wolf =
    (state.identityConfirmed && babies.length === 0) ||
    (babies.length > 0 &&
      babies.every(
        (seat) =>
          deadIdentityKeys.includes(dualIdentityKey(seat, 'upper')) &&
          deadIdentityKeys.includes(dualIdentityKey(seat, 'lower')),
      ))
  return { good, wolf }
}

const determineWinner = (state: DualGameState): DualCamp | null => {
  const conditions = victoryConditions(state, state.deadIdentityKeys)
  if (conditions.good) return 'good'
  if (conditions.wolf) return 'wolf'
  return null
}

const victoryReason = (
  winner: DualCamp | 'draw',
  effect: DualEffectIntent,
): DualGameResultReason => ({
  code:
    winner === 'draw'
      ? 'simultaneous-victory'
      : winner === 'good'
        ? 'all-wolves-dead'
        : 'all-gold-babies-dead',
  effectType:
    effect.type === 'wolf-attack' ||
    effect.type === 'poison' ||
    effect.type === 'exile' ||
    effect.type === 'shot' ||
    effect.type === 'bomb' ||
    effect.type === 'charm'
      ? effect.type
      : 'wolf-attack',
})

const detectVictoryCandidateFor =
  (state: DualGameState) =>
  (beforePendingKeys: string[], afterPendingKeys: string[], effect: DualEffectIntent) => {
    const before = victoryConditions(state, [...state.deadIdentityKeys, ...beforePendingKeys])
    const after = victoryConditions(state, [...state.deadIdentityKeys, ...afterPendingKeys])
    const goodTriggered = !before.good && after.good
    const wolfTriggered = !before.wolf && after.wolf
    if (!goodTriggered && !wolfTriggered) return null
    const winner: DualCamp | 'draw' =
      goodTriggered && wolfTriggered ? 'draw' : goodTriggered ? 'good' : 'wolf'
    return { winner, reason: victoryReason(winner, effect) }
  }

export const useDualGameStore = defineStore('dual-game', {
  state: initialState,

  getters: {
    seats: (state): number[] => allSeatsFor(state),
    playerSeats: (state): number[] => Object.keys(state.assignments).map(Number),
    activeIdentityBySeat:
      (state) =>
      (seat: number): ActiveIdentity | null =>
        activeIdentity(state, seat),
    activeSeatsByRole:
      (state) =>
      (roleId: DualRoleId): number[] =>
        activeSeatsForRole(state, roleId),
    isRoleActive:
      (state) =>
      (roleId: DualRoleId): boolean =>
        roleIsActive(state, roleId),
    isPlayerOut:
      (state) =>
      (seat: number): boolean =>
        activeIdentity(state, seat) === null,
    isIdentityDead:
      (state) =>
      (seat: number, slot: DualIdentitySlot): boolean =>
        state.deadIdentityKeys.includes(dualIdentityKey(seat, slot)),
    identityLifecycle:
      (state) =>
      (seat: number, slot: DualIdentitySlot): DualCardLifecycle => {
        const key = dualIdentityKey(seat, slot)
        if (state.deadIdentityKeys.includes(key)) return 'dead'
        if (
          state.settlementWindow?.status !== 'closed' &&
          state.settlementWindow?.pendingDeaths.some((death) => death.identityKey === key)
        ) {
          return 'pending-death'
        }
        const identity = activeIdentity(state, seat)
        if (identity?.slot === slot) return 'active'
        const roleId =
          slot === 'god' ? state.moderatorRole : (state.assignments[seat]?.[slot] ?? null)
        if (!roleId) return 'unknown'
        return 'dormant'
      },
    identityCountByRole:
      (state) =>
      (roleId: DualRoleId): number =>
        assignmentCount(state, roleId),
    identityKeysByRole:
      (state) =>
      (roleId: DualRoleId): string[] =>
        identityKeysForRole(state, roleId),
    identityResource:
      (state) =>
      (identityKey: string, resourceId: DualCardResourceId): number =>
        identityResourceAmount(state, identityKey, resourceId),
    antidoteAvailable: (state): boolean =>
      Boolean(activeResourceIdentityKeyFor(state, 'witch', 'antidote')),
    poisonAvailable: (state): boolean =>
      Boolean(activeResourceIdentityKeyFor(state, 'witch', 'poison')),
    identityErrors: (state): string[] => identityValidationErrors(state),
    goldBabySeats: (state): number[] =>
      state.identityConfirmed ? derivedGoldBabySeats(state) : [...state.goldBabyMarkers],
    wolfIdentityKeys: (state): string[] => wolfIdentityKeys(state),
    activeWolfSeats: (state): number[] => [
      ...activeWolfSeatsFor(state),
      ...(hiddenWolfCanCarryFor(state) ? activeSeatsForRole(state, 'hidden_wolf') : []),
    ],
    hasActiveWolf: (state): boolean => wolfRoleIsActive(state) || hiddenWolfCanCarryFor(state),
    hasActiveWolfTeam: (state): boolean => wolfRoleIsActive(state),
    hiddenWolfCanCarry: (state): boolean => hiddenWolfCanCarryFor(state),
    activeHiddenWolfIdentityKeys: (state): string[] =>
      activeIdentityKeysForRole(state, 'hidden_wolf'),
    hiddenWolfLearnedRole:
      (state) =>
      (identityKey: string): DualRoleId | null =>
        state.hiddenWolfLearnedRoles[identityKey] ?? null,
    silencedSeatForToday: (state): number | null =>
      state.silencedRound === state.round ? state.silencedSeat : null,
    crowMarkedSeatForToday: (state): number | null =>
      state.crowMarkedRound === state.round ? state.crowMarkedSeat : null,
    currentDeathShotCardId: (state): 'hunter' | 'wolf_king' | null => {
      if (!state.currentDeathShotIdentityKey) return null
      const roleId = roleIdForIdentityKey(state, state.currentDeathShotIdentityKey)
      return roleId === 'hunter' || roleId === 'wolf_king' ? roleId : null
    },
    seatCanVote:
      (state) =>
      (seat: number): boolean => {
        const identity = activeIdentity(state, seat)
        return Boolean(
          identity && !state.noVoteIdentityKeys.includes(dualIdentityKey(seat, identity.slot)),
        )
      },
    dueOldRogueDeaths: (state): DelayedOldRogueDeath[] =>
      state.delayedOldRogueDeaths.filter(
        (death) => death.diesAfterSpeechOnRound <= state.round,
      ),
    gravediggerResult: (
      state,
    ): { identityKey: string; camp: DualCamp; roleId: DualRoleId } | null => {
      if (!state.lastExiledIdentityKey) return null
      const roleId = roleIdForIdentityKey(state, state.lastExiledIdentityKey)
      if (!roleId) return null
      return {
        identityKey: state.lastExiledIdentityKey,
        camp: dualRoleById[roleId].camp,
        roleId,
      }
    },
    currentVictoryCandidate: (state): DualVictoryCandidate | null =>
      currentVictoryCandidate(state.settlementWindow),
    canWolfPierce: (state): boolean =>
      state.config.variants.wolfPiercing &&
      Object.entries(state.assignments).some(
        ([seat, assignment]) =>
          Boolean(assignment.upper) &&
          Boolean(assignment.lower) &&
          dualRoleById[assignment.upper!].defaultCategory === 'wolf' &&
          dualRoleById[assignment.lower!].defaultCategory === 'wolf' &&
          dualRoleById[activeIdentity(state, Number(seat))?.roleId ?? 'villager']
            .defaultCategory === 'wolf',
      ),
    seerResult: (state): { camp: DualCamp; roleId: DualRoleId | null } | null => {
      if (!state.selections.seerTarget) return null
      const identity = activeIdentity(state, state.selections.seerTarget)
      if (!identity && !state.identityConfirmed) return { camp: 'good', roleId: null }
      if (!identity) return null
      if (identity.roleId === 'hidden_wolf') {
        const identityKey = dualIdentityKey(state.selections.seerTarget, identity.slot)
        return {
          camp: 'good',
          roleId: state.config.variants.seerRevealsRole
            ? (state.hiddenWolfLearnedRoles[identityKey] ?? null)
            : null,
        }
      }
      return { camp: dualRoleById[identity.roleId].camp, roleId: identity.roleId }
    },
    isNight: (state): boolean =>
      ((state.step === 'sheriff-transfer' || state.step === 'death-shot') &&
        state.settlementWindow?.phase === 'night') ||
      [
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
      ].includes(state.step),
  },

  actions: {
    configure(config: DualGameConfig) {
      this.$reset()
      this.config = cloneConfig(config)
      this.configConfirmed = true
      this.assignments = emptyAssignments(config.participantCount)
    },
    setIdentityRole(roleId: DualRoleId) {
      this.identityRole = roleId
    },
    toggleIdentity(seat: number, slot: DualIdentitySlot) {
      if (seat === 1 && slot === 'god') {
        this.toggleModeratorIdentity()
        return
      }
      if (slot === 'god') return
      const assignment = this.assignments[seat]
      if (!assignment) return
      delete this.identityResources[dualIdentityKey(seat, slot)]
      assignment[slot] = assignment[slot] === this.identityRole ? null : this.identityRole
      reconcileIdentityResources(this)
    },
    toggleModeratorIdentity() {
      delete this.identityResources[dualIdentityKey(1, 'god')]
      this.moderatorRole = this.moderatorRole === this.identityRole ? null : this.identityRole
      reconcileIdentityResources(this)
    },
    registerRole(roleId: DualRoleId, keys: string[], includeModerator = false) {
      const normalizedKeys = [
        ...keys,
        ...(includeModerator && !keys.includes(dualIdentityKey(1, 'god'))
          ? [dualIdentityKey(1, 'god')]
          : []),
      ]
      const expected = this.config.cardCounts[roleId]
      if (normalizedKeys.length !== expected) return false
      const parsed = normalizedKeys.map(parseIdentityKey)
      if (parsed.some((identity) => !identity)) return false
      if (
        parsed.some(
          (identity) => identity?.slot !== 'god' && !this.assignments[identity?.seat ?? -1],
        )
      )
        return false
      const hasConflict = parsed.some((identity) => {
        if (!identity) return false
        const assigned =
          identity.slot === 'god'
            ? this.moderatorRole
            : this.assignments[identity.seat]?.[identity.slot]
        return Boolean(assigned && assigned !== roleId)
      })
      if (hasConflict) return false

      this.saveCheckpoint()
      for (const assignment of Object.values(this.assignments)) {
        if (assignment.upper === roleId) assignment.upper = null
        if (assignment.lower === roleId) assignment.lower = null
      }
      if (this.moderatorRole === roleId) this.moderatorRole = null
      for (const identity of parsed) {
        if (!identity) continue
        if (identity.slot === 'god') this.moderatorRole = roleId
        else this.assignments[identity.seat]![identity.slot] = roleId
      }
      reconcileIdentityResources(this)

      this.addEvent('identities-registered', 'night', {
        cardId: roleId,
        identityIds: normalizedKeys,
      })

      const specialRolesComplete = dualRoleOrder
        .filter((item) => item !== 'villager')
        .every((item) => assignmentCount(this, item) === this.config.cardCounts[item])
      if (specialRolesComplete) {
        const emptySlots = Object.entries(this.assignments).flatMap(([seatValue, assignment]) => {
          const seat = Number(seatValue)
          const identities: Array<{ seat: number; slot: DualPlayerIdentitySlot }> = []
          if (!assignment.upper) identities.push({ seat, slot: 'upper' })
          if (!assignment.lower) identities.push({ seat, slot: 'lower' })
          return identities
        })
        const moderatorNeedsVillager = !this.moderatorRole
        if (
          emptySlots.length + Number(moderatorNeedsVillager) ===
          this.config.cardCounts.villager
        ) {
          for (const identity of emptySlots) {
            this.assignments[identity.seat]![identity.slot] = 'villager'
          }
          if (moderatorNeedsVillager) this.moderatorRole = 'villager'
          reconcileIdentityResources(this)
          const errors = identityValidationErrors(this)
          this.identityConfirmed = errors.length === 0
          if (this.identityConfirmed) {
            this.addEvent('identity-registration-completed', 'setup', {
              participantCount: this.config.participantCount,
              identityCount: this.config.identityCount,
              goldBabySeats: derivedGoldBabySeats(this),
              autofilledVillagers: true,
            })
          }
        }
      }
      return true
    },
    resetIdentities() {
      this.assignments = emptyAssignments(this.config.participantCount)
      this.moderatorRole = null
      this.goldBabyMarkers = []
      this.identityConfirmed = false
      this.deadIdentityKeys = []
      this.settlementWindow = null
      this.settlementCounter = 0
      this.identityResources = {}
      this.elderLastTargetByIdentity = {}
      this.silencedSeat = null
      this.silencedRound = null
      this.crowLastTargetByIdentity = {}
      this.crowMarkedSeat = null
      this.crowMarkedRound = null
      this.hiddenWolfLearnedRoles = {}
      this.wolfBeautyCharmTargets = {}
      this.lastExiledIdentityKey = null
      this.currentDeathShotIdentityKey = null
      this.deferredDawnShotIdentityKeys = []
      this.processedDeathSkillIdentityKeys = []
      this.revealedIdiotIdentityKeys = []
      this.noVoteIdentityKeys = []
      this.sequencePrinceUsed = false
      this.sequencePrinceOfferedRound = null
      this.dayVoteTieCount = 0
      this.dayVoteTieCandidateSeats = []
      this.pendingBomb = null
      this.delayedOldRogueDeaths = []
      this.settlementReturnStep = null
      this.sheriffSeat = null
      this.sheriffIdentityKey = null
      this.sheriffElectionCompleted = false
      this.sheriffTransferFromIdentityKey = null
      this.events = []
      this.eventCounter = 0
      this.history = []
      this.step = 'gold-babies'
    },
    loadDemoAssignments() {
      if (this.config.seatCount !== defaultDualConfig.seatCount) return false
      const countsMatch = dualRoleOrder.every(
        (roleId) => this.config.cardCounts[roleId] === defaultDualConfig.cardCounts[roleId],
      )
      if (!countsMatch) return false
      this.assignments = cloneAssignments(defaultDualAssignments)
      this.moderatorRole = defaultDualModeratorRole
      this.goldBabyMarkers = derivedGoldBabySeats(this)
      reconcileIdentityResources(this)
      return true
    },
    confirmIdentities() {
      if (identityValidationErrors(this).length > 0) return false
      this.identityConfirmed = true
      reconcileIdentityResources(this)
      this.step = 'night-intro'
      this.addEvent('identity-registration-completed', 'setup', {
        participantCount: this.config.participantCount,
        identityCount: this.config.identityCount,
        goldBabySeats: derivedGoldBabySeats(this),
        autofilledVillagers: false,
      })
      return true
    },
    addEvent<Type extends DualGameEventType>(
      type: Type,
      phase: DualGameEventPhase,
      payload: DualGameEventPayloadMap[Type],
    ) {
      this.eventCounter += 1
      this.events.push({
        id: `dual-event-${this.eventCounter}`,
        round: this.round,
        phase,
        createdOrder: this.eventCounter,
        type,
        payload,
      } as DualGameEvent)
    },
    saveCheckpoint() {
      const snapshot: DualSnapshot = {
        assignments: cloneAssignments(this.assignments),
        moderatorRole: this.moderatorRole,
        goldBabyMarkers: [...this.goldBabyMarkers],
        deadIdentityKeys: [...this.deadIdentityKeys],
        step: this.step,
        round: this.round,
        selections: { ...this.selections },
        nightDeaths: this.nightDeaths.map((death) => ({ ...death })),
        dayDeaths: this.dayDeaths.map((death) => ({ ...death })),
        sheriffSeat: this.sheriffSeat,
        sheriffIdentityKey: this.sheriffIdentityKey,
        sheriffElectionCompleted: this.sheriffElectionCompleted,
        sheriffTransferFromIdentityKey: this.sheriffTransferFromIdentityKey,
        identityResources: cloneIdentityResources(this.identityResources),
        elderLastTargetByIdentity: { ...this.elderLastTargetByIdentity },
        silencedSeat: this.silencedSeat,
        silencedRound: this.silencedRound,
        crowLastTargetByIdentity: { ...this.crowLastTargetByIdentity },
        crowMarkedSeat: this.crowMarkedSeat,
        crowMarkedRound: this.crowMarkedRound,
        hiddenWolfLearnedRoles: { ...this.hiddenWolfLearnedRoles },
        wolfBeautyCharmTargets: { ...this.wolfBeautyCharmTargets },
        lastExiledIdentityKey: this.lastExiledIdentityKey,
        currentDeathShotIdentityKey: this.currentDeathShotIdentityKey,
        deferredDawnShotIdentityKeys: [...this.deferredDawnShotIdentityKeys],
        processedDeathSkillIdentityKeys: [...this.processedDeathSkillIdentityKeys],
        revealedIdiotIdentityKeys: [...this.revealedIdiotIdentityKeys],
        noVoteIdentityKeys: [...this.noVoteIdentityKeys],
        sequencePrinceUsed: this.sequencePrinceUsed,
        sequencePrinceOfferedRound: this.sequencePrinceOfferedRound,
        dayVoteTieCount: this.dayVoteTieCount,
        dayVoteTieCandidateSeats: [...this.dayVoteTieCandidateSeats],
        pendingBomb: this.pendingBomb
          ? { ...this.pendingBomb, voterSeats: [...this.pendingBomb.voterSeats] }
          : null,
        delayedOldRogueDeaths: this.delayedOldRogueDeaths.map((death) => ({ ...death })),
        settlementReturnStep: this.settlementReturnStep,
        settlementWindow: this.settlementWindow
          ? cloneSettlementWindow(this.settlementWindow)
          : null,
        settlementCounter: this.settlementCounter,
        events: this.events.map(cloneEvent),
        eventCounter: this.eventCounter,
        result: this.result ? cloneResult(this.result) : null,
      }
      this.history.push(snapshot)
    },
    undo() {
      const snapshot = this.history.pop()
      if (!snapshot) return false
      this.assignments = cloneAssignments(snapshot.assignments)
      this.moderatorRole = snapshot.moderatorRole
      this.goldBabyMarkers = [...snapshot.goldBabyMarkers]
      this.deadIdentityKeys = [...snapshot.deadIdentityKeys]
      this.step = snapshot.step
      this.round = snapshot.round
      this.selections = { ...snapshot.selections }
      this.nightDeaths = snapshot.nightDeaths.map((death) => ({ ...death }))
      this.dayDeaths = snapshot.dayDeaths.map((death) => ({ ...death }))
      this.sheriffSeat = snapshot.sheriffSeat
      this.sheriffIdentityKey = snapshot.sheriffIdentityKey
      this.sheriffElectionCompleted = snapshot.sheriffElectionCompleted
      this.sheriffTransferFromIdentityKey = snapshot.sheriffTransferFromIdentityKey
      this.identityResources = cloneIdentityResources(snapshot.identityResources)
      this.elderLastTargetByIdentity = { ...snapshot.elderLastTargetByIdentity }
      this.silencedSeat = snapshot.silencedSeat
      this.silencedRound = snapshot.silencedRound
      this.crowLastTargetByIdentity = { ...snapshot.crowLastTargetByIdentity }
      this.crowMarkedSeat = snapshot.crowMarkedSeat
      this.crowMarkedRound = snapshot.crowMarkedRound
      this.hiddenWolfLearnedRoles = { ...snapshot.hiddenWolfLearnedRoles }
      this.wolfBeautyCharmTargets = { ...snapshot.wolfBeautyCharmTargets }
      this.lastExiledIdentityKey = snapshot.lastExiledIdentityKey
      this.currentDeathShotIdentityKey = snapshot.currentDeathShotIdentityKey
      this.deferredDawnShotIdentityKeys = [...snapshot.deferredDawnShotIdentityKeys]
      this.processedDeathSkillIdentityKeys = [...snapshot.processedDeathSkillIdentityKeys]
      this.revealedIdiotIdentityKeys = [...snapshot.revealedIdiotIdentityKeys]
      this.noVoteIdentityKeys = [...snapshot.noVoteIdentityKeys]
      this.sequencePrinceUsed = snapshot.sequencePrinceUsed
      this.sequencePrinceOfferedRound = snapshot.sequencePrinceOfferedRound
      this.dayVoteTieCount = snapshot.dayVoteTieCount
      this.dayVoteTieCandidateSeats = [...snapshot.dayVoteTieCandidateSeats]
      this.pendingBomb = snapshot.pendingBomb
        ? { ...snapshot.pendingBomb, voterSeats: [...snapshot.pendingBomb.voterSeats] }
        : null
      this.delayedOldRogueDeaths = snapshot.delayedOldRogueDeaths.map((death) => ({ ...death }))
      this.settlementReturnStep = snapshot.settlementReturnStep
      this.settlementWindow = snapshot.settlementWindow
        ? cloneSettlementWindow(snapshot.settlementWindow)
        : null
      this.settlementCounter = snapshot.settlementCounter
      this.events = snapshot.events.map(cloneEvent)
      this.eventCounter = snapshot.eventCounter
      this.result = snapshot.result ? cloneResult(snapshot.result) : null
      return true
    },
    nextNightStep(after: string): DualGameStep {
      if (usesFirstBoardNightFlow(this)) {
        const fixedStepId =
          after === 'wolf'
            ? 'wolf-team'
            : after === 'witch'
              ? 'witch'
              : after === 'hunter'
                ? 'hunter-status'
                : after === 'wolf_king'
                  ? 'wolf-king-status'
                  : after
        return nextFixedNightStepFor(this, fixedStepId)
      }
      const candidates: Array<{ roleId: DualRoleId; step: DualGameStep }> = [
        { roleId: 'seer', step: 'seer' },
        { roleId: 'witch', step: 'witch-info' },
        { roleId: 'hunter', step: 'hunter-check' },
        { roleId: 'elder', step: 'elder' },
      ]
      const startByRole: Record<string, number> = {
        wolf: 0,
        seer: 1,
        witch: 2,
        hunter: 3,
        elder: 4,
      }
      const next = candidates.slice(startByRole[after] ?? candidates.length).find((item) => {
        const needsRegistration =
          !this.identityConfirmed &&
          assignmentCount(this, item.roleId) !== this.config.cardCounts[item.roleId]
        return needsRegistration || roleIsActive(this, item.roleId)
      })
      return next?.step ?? 'night-resolve'
    },
    beginNight() {
      this.saveCheckpoint()
      this.nightDeaths = []
      this.dayDeaths = []
      this.selections = freshSelections()
      this.silencedSeat = null
      this.silencedRound = null
      this.crowMarkedSeat = null
      this.crowMarkedRound = null
      this.currentDeathShotIdentityKey = null
      this.deferredDawnShotIdentityKeys = []
      this.processedDeathSkillIdentityKeys = []
      this.settlementCounter += 1
      this.settlementWindow = createSettlementWindow(
        `settlement-night-${this.round}-${this.settlementCounter}`,
        'night',
      )
      this.settlementReturnStep = 'dawn'
      if (this.round === 1 && this.goldBabyMarkers.length === 0) {
        this.step = 'gold-babies'
        return
      }
      this.startNightOrder()
    },
    confirmGoldBabies(seats: number[]) {
      const uniqueSeats = [...new Set(seats)].sort((first, second) => first - second)
      if (
        uniqueSeats.length === 0 ||
        uniqueSeats.length > this.config.variants.goldBabyLimit ||
        uniqueSeats.some((seat) => !this.assignments[seat])
      ) {
        return false
      }
      this.saveCheckpoint()
      this.goldBabyMarkers = uniqueSeats
      this.addEvent('gold-babies-confirmed', 'setup', {
        seats: uniqueSeats,
      })
      this.startNightOrder()
      return true
    },
    startNightOrder() {
      if (usesFirstBoardNightFlow(this)) {
        this.step = nextFixedNightStepFor(this, null)
        return
      }
      this.startWolfStep()
    },
    startWolfStep() {
      this.step = 'wolves'
    },
    confirmWolfTarget(seat: number | null) {
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && (!targetKey || !wolfRoleIsActive(this))) return false
      this.saveCheckpoint()
      this.selections.wolfTarget = seat
      this.selections.wolfTargetIdentityKey = targetKey
      if (targetKey) {
        if (!this.settlementWindow) {
          this.settlementCounter += 1
          this.settlementWindow = createSettlementWindow(
            `settlement-night-${this.round}-${this.settlementCounter}`,
            'night',
          )
        }
        this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
          id: `${this.settlementWindow.id}:wolf-attack`,
          type: 'wolf-attack',
          sourceIdentityKeys: activeWolfIdentityKeysFor(this),
          targetIdentityKeys: [targetKey],
          resourceConsumptions: [],
        })
      }
      const actorIdentityIds = activeWolfIdentityKeysFor(this)
      if (targetKey && this.settlementWindow) {
        this.addEvent('wolf-targeted', 'night', {
          actorIdentityIds,
          targetIdentityId: targetKey,
          effectId: `${this.settlementWindow.id}:wolf-attack`,
          settlementWindowId: this.settlementWindow.id,
        })
      } else if (this.settlementWindow) {
        this.addEvent('wolf-passed', 'night', {
          actorIdentityIds,
          reason: actorIdentityIds.length ? 'chosen' : 'no-active-wolf',
          settlementWindowId: this.settlementWindow.id,
        })
      }
      this.step = this.nextNightStep('wolf')
      return true
    },
    confirmWolfBeautyCharm(seat: number | null) {
      const actorIdentityKeys = activeIdentityKeysForRole(this, 'wolf_beauty')
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && (!targetKey || actorIdentityKeys.length === 0)) return false
      this.saveCheckpoint()
      this.selections.wolfBeautyCharmTarget = seat
      this.selections.wolfBeautyCharmTargetIdentityKey = targetKey
      for (const identityKey of actorIdentityKeys) {
        if (targetKey) this.wolfBeautyCharmTargets[identityKey] = targetKey
        else delete this.wolfBeautyCharmTargets[identityKey]
      }
      this.addEvent('wolf-beauty-charmed', 'night', {
        actorIdentityIds: actorIdentityKeys,
        targetIdentityId: targetKey,
      })
      this.step = this.nextNightStep('wolf-beauty-charm')
      return true
    },
    confirmSeerTarget(seat: number) {
      const targetKey = targetIdentityKey(this, seat)
      if (!targetKey) return false
      this.saveCheckpoint()
      this.selections.seerTarget = seat
      this.selections.seerTargetIdentityKey = targetKey
      const result = activeIdentity(this, seat)
      const resultCamp: DualCamp =
        result && result.roleId !== 'hidden_wolf' && dualRoleById[result.roleId].camp === 'wolf'
          ? 'wolf'
          : 'good'
      this.addEvent('seer-inspected', 'night', {
        actorIdentityIds: activeIdentityKeysForRole(this, 'seer'),
        targetIdentityId: targetKey,
        resultCamp,
      })
      this.step = 'seer-result'
      return true
    },
    acknowledgeSeerResult() {
      this.saveCheckpoint()
      this.step = this.nextNightStep('seer')
    },
    confirmWitchInfo() {
      this.saveCheckpoint()
      this.step = 'witch-save'
    },
    consumeIdentityResource(identityKey: string, resourceId: DualCardResourceId) {
      const current = identityResourceAmount(this, identityKey, resourceId)
      if (current <= 0) return false
      this.identityResources[identityKey] = {
        ...this.identityResources[identityKey],
        [resourceId]: current - 1,
      }
      return true
    },
    confirmWitchSave(use: boolean) {
      const target = this.selections.wolfTarget
      const targetKey = this.selections.wolfTargetIdentityKey
      const antidoteIdentityKey = activeResourceIdentityKeyFor(this, 'witch', 'antidote')
      if (use && (!target || !targetKey || !antidoteIdentityKey)) return false
      const witchSeats = activeSeatsForRole(this, 'witch')
      const witchIdentityKeys = activeIdentityKeysForRole(this, 'witch')
      const selfSaveAllowed =
        this.round === 1
          ? this.config.variants.witchFirstNightSelfSave
          : this.config.variants.witchLaterSelfSave
      if (use && target && witchSeats.includes(target) && !selfSaveAllowed) return false
      this.saveCheckpoint()
      this.selections.witchSave = use
      this.selections.witchSaveTargetIdentityKey = use ? targetKey : null
      let antidoteEffectId: string | undefined
      if (use && targetKey && this.settlementWindow) {
        antidoteEffectId = `${this.settlementWindow.id}:antidote`
        this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
          id: antidoteEffectId,
          type: 'antidote',
          sourceIdentityKeys: witchIdentityKeys,
          targetIdentityKeys: [targetKey],
          resourceConsumptions: [
            {
              identityKey: antidoteIdentityKey!,
              resource: 'antidote' as const,
              amount: 1,
            },
          ],
        })
        const wolfEffect = this.settlementWindow.effects.find(
          (effect) => effect.type === 'wolf-attack',
        )
        if (wolfEffect) {
          this.settlementWindow = preventSettlementEffect(
            this.settlementWindow,
            wolfEffect.id,
            antidoteEffectId,
          )
        }
        this.consumeIdentityResource(antidoteIdentityKey!, 'antidote')
      }
      if (use && targetKey && antidoteEffectId && this.settlementWindow) {
        this.addEvent('antidote-used', 'night', {
          actorIdentityIds: witchIdentityKeys,
          targetIdentityId: targetKey,
          effectId: antidoteEffectId,
          settlementWindowId: this.settlementWindow.id,
          resourceConsumptions: [
            {
              identityId: antidoteIdentityKey!,
              resourceId: 'antidote',
              amount: 1,
            },
          ],
        })
      } else {
        this.addEvent('antidote-skipped', 'night', { actorIdentityIds: witchIdentityKeys })
      }
      this.step = 'witch-poison'
      return true
    },
    confirmWitchPoison(seat: number | null) {
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && this.selections.witchSave && !this.config.variants.witchCanUseBothPotions) {
        return false
      }
      const poisonIdentityKey = activeResourceIdentityKeyFor(this, 'witch', 'poison')
      if (seat && (!targetKey || !poisonIdentityKey)) return false
      this.saveCheckpoint()
      this.selections.witchPoisonTarget = seat
      this.selections.witchPoisonTargetIdentityKey = targetKey
      const witchIdentityKeys = activeIdentityKeysForRole(this, 'witch')
      let poisonEffectId: string | undefined
      if (seat && targetKey && this.settlementWindow) {
        poisonEffectId = `${this.settlementWindow.id}:poison`
        const alreadyHitByWolf = this.settlementWindow.effects.some(
          (effect) =>
            effect.type === 'wolf-attack' &&
            effect.status !== 'prevented' &&
            effect.status !== 'skipped' &&
            !effect.preventedByEffectId &&
            effect.targetIdentityKeys.includes(targetKey),
        )
        if (roleIdForIdentityKey(this, targetKey) === 'old_rogue' && !alreadyHitByWolf) {
          this.delayedOldRogueDeaths.push({
            identityKey: targetKey,
            cause: 'poison',
            diesAfterSpeechOnRound: this.round,
          })
          this.addEvent('old-rogue-delayed', 'night', {
            actorIdentityId: targetKey,
            cause: 'poison',
            diesAfterSpeechOnRound: this.round,
          })
        } else {
          this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
            id: poisonEffectId,
            type: 'poison',
            sourceIdentityKeys: witchIdentityKeys,
            targetIdentityKeys: [targetKey],
            resourceConsumptions: [
              {
                identityKey: poisonIdentityKey!,
                resource: 'poison' as const,
                amount: 1,
              },
            ],
          })
        }
        this.consumeIdentityResource(poisonIdentityKey!, 'poison')
      }
      if (seat && targetKey && poisonEffectId && this.settlementWindow) {
        this.addEvent('poison-used', 'night', {
          actorIdentityIds: witchIdentityKeys,
          targetIdentityId: targetKey,
          effectId: poisonEffectId,
          settlementWindowId: this.settlementWindow.id,
          resourceConsumptions: [
            {
              identityId: poisonIdentityKey!,
              resourceId: 'poison',
              amount: 1,
            },
          ],
        })
      } else {
        this.addEvent('poison-skipped', 'night', { actorIdentityIds: witchIdentityKeys })
      }
      this.step = this.nextNightStep('witch')
      return true
    },
    confirmHunterCheck() {
      this.saveCheckpoint()
      this.addEvent('role-status-confirmed', 'night', {
        cardId: 'hunter',
        actorIdentityIds: activeIdentityKeysForRole(this, 'hunter'),
      })
      this.step = this.nextNightStep('hunter')
    },
    confirmElderTarget(seat: number | null) {
      const actorIdentityKeys = activeIdentityKeysForRole(this, 'elder')
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && (!targetKey || actorIdentityKeys.length === 0)) return false
      if (
        seat &&
        actorIdentityKeys.some((identityKey) => this.elderLastTargetByIdentity[identityKey] === seat)
      ) {
        return false
      }
      this.saveCheckpoint()
      this.selections.elderTarget = seat
      this.selections.elderTargetIdentityKey = targetKey
      if (seat && targetKey) {
        for (const identityKey of actorIdentityKeys) {
          this.elderLastTargetByIdentity[identityKey] = seat
        }
        this.silencedSeat = seat
        this.silencedRound = this.round
        this.addEvent('elder-targeted', 'night', {
          actorIdentityIds: actorIdentityKeys,
          targetIdentityId: targetKey,
          targetSeat: seat,
          appliesOnRound: this.round,
        })
      } else {
        this.addEvent('night-step-confirmed', 'night', {
          stepId: 'elder-pass',
          actorIdentityIds: actorIdentityKeys,
          active: actorIdentityKeys.length > 0,
        })
      }
      this.step = this.nextNightStep('elder')
      return true
    },
    confirmElderAction() {
      return this.confirmElderTarget(null)
    },
    confirmHiddenWolfTarget(seat: number | null) {
      const actorIdentityKeys = activeIdentityKeysForRole(this, 'hidden_wolf')
      const canCarry = hiddenWolfCanCarryFor(this)
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && (!canCarry || !targetKey || actorIdentityKeys.length === 0)) return false
      if (!this.settlementWindow) return false
      this.saveCheckpoint()
      this.selections.hiddenWolfTarget = seat
      this.selections.hiddenWolfTargetIdentityKey = targetKey
      if (seat && targetKey) {
        this.selections.wolfTarget = seat
        this.selections.wolfTargetIdentityKey = targetKey
        const effectId = `${this.settlementWindow.id}:hidden-wolf-attack`
        this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
          id: effectId,
          type: 'wolf-attack',
          sourceIdentityKeys: actorIdentityKeys,
          targetIdentityKeys: [targetKey],
          resourceConsumptions: [],
        })
        this.addEvent('hidden-wolf-targeted', 'night', {
          actorIdentityIds: actorIdentityKeys,
          targetIdentityId: targetKey,
          effectId,
          settlementWindowId: this.settlementWindow.id,
        })
      } else {
        this.addEvent('hidden-wolf-passed', 'night', {
          actorIdentityIds: actorIdentityKeys,
          reason: canCarry ? 'chosen' : 'not-carrying',
          settlementWindowId: this.settlementWindow.id,
        })
      }
      this.step = this.nextNightStep('hidden-wolf-action')
      return true
    },
    confirmCrowTarget(seat: number | null) {
      const actorIdentityKeys = activeIdentityKeysForRole(this, 'crow')
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && (!targetKey || actorIdentityKeys.length === 0)) return false
      if (
        seat &&
        actorIdentityKeys.some((identityKey) => this.crowLastTargetByIdentity[identityKey] === seat)
      ) {
        return false
      }
      this.saveCheckpoint()
      this.selections.crowTarget = seat
      this.selections.crowTargetIdentityKey = targetKey
      if (seat && targetKey) {
        for (const identityKey of actorIdentityKeys) {
          this.crowLastTargetByIdentity[identityKey] = seat
        }
        this.crowMarkedSeat = seat
        this.crowMarkedRound = this.round
        this.addEvent('crow-targeted', 'night', {
          actorIdentityIds: actorIdentityKeys,
          targetIdentityId: targetKey,
          targetSeat: seat,
          bonusVotes: 1,
          appliesOnRound: this.round,
        })
      } else {
        this.addEvent('night-step-confirmed', 'night', {
          stepId: 'crow-pass',
          actorIdentityIds: actorIdentityKeys,
          active: actorIdentityKeys.length > 0,
        })
      }
      this.step = this.nextNightStep('crow')
      return true
    },
    confirmGravediggerInfo() {
      const actorIdentityKeys = activeIdentityKeysForRole(this, 'gravedigger')
      const result = this.gravediggerResult
      this.saveCheckpoint()
      this.addEvent('gravedigger-inspected', 'night', {
        actorIdentityIds: actorIdentityKeys,
        targetIdentityId: result?.identityKey ?? null,
        resultCamp: result?.camp ?? null,
      })
      this.step = this.nextNightStep('gravedigger')
      return true
    },
    confirmHiddenWolfLearn(seat: number | null) {
      const actorIdentityKeys = activeIdentityKeysForRole(this, 'hidden_wolf')
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      const learnedRoleId = targetKey ? roleIdForIdentityKey(this, targetKey) : null
      if (seat && (!targetKey || !learnedRoleId || actorIdentityKeys.length === 0)) return false
      this.saveCheckpoint()
      this.selections.hiddenWolfLearnTarget = seat
      this.selections.hiddenWolfLearnTargetIdentityKey = targetKey
      if (learnedRoleId) {
        for (const identityKey of actorIdentityKeys) {
          this.hiddenWolfLearnedRoles[identityKey] = learnedRoleId
        }
      }
      this.addEvent('hidden-wolf-learned', 'night', {
        actorIdentityIds: actorIdentityKeys,
        targetIdentityId: targetKey,
        learnedCardId: learnedRoleId,
      })
      this.step = this.nextNightStep('hidden-wolf-learn')
      return true
    },
    skipInactiveRole(roleId: 'seer' | 'witch' | 'hunter' | 'elder') {
      if (roleIsActive(this, roleId)) return false
      this.saveCheckpoint()
      this.addEvent('inactive-role-skipped', 'night', { cardId: roleId })
      this.step = this.nextNightStep(roleId)
      return true
    },
    confirmFixedNightStep(
      stepId:
        | 'hidden-wolf-action'
        | 'wolf-king-status'
        | 'crow'
        | 'gravedigger'
        | 'sequence_prince'
        | 'bomb'
        | 'idiot'
        | 'old_rogue'
        | 'hidden-wolf-learn',
    ) {
      if (stepId === 'hidden-wolf-action') return this.confirmHiddenWolfTarget(null)
      if (stepId === 'crow') return this.confirmCrowTarget(null)
      if (stepId === 'gravedigger') return this.confirmGravediggerInfo()
      if (stepId === 'hidden-wolf-learn') return this.confirmHiddenWolfLearn(null)
      const definition = firstDualBoardNightOrder.find((item) => item.id === stepId)
      if (!definition) return false
      this.saveCheckpoint()
      const actorIdentityKeys = definition.roleIds.flatMap((roleId) =>
        activeIdentityKeysForRole(this, roleId),
      )
      this.addEvent('night-step-confirmed', 'night', {
        stepId,
        actorIdentityIds: actorIdentityKeys,
        active: actorIdentityKeys.length > 0,
      })
      this.step = nextFixedNightStepFor(this, stepId)
      return true
    },
    completeGame(winner: DualCamp | 'draw', reason: DualGameResultReason) {
      this.addEvent('game-completed', 'result', { winner, reason })
      this.result = {
        winner,
        reason,
        rounds: this.round,
        events: this.events.map(cloneEvent),
      }
      this.step = 'game-over'
    },
    recordSettlementEffect(effect: DualEffectIntent, transitionedIdentityKeys: string[]) {
      if (
        effect.type !== 'wolf-attack' &&
        effect.type !== 'poison' &&
        effect.type !== 'exile' &&
        effect.type !== 'shot' &&
        effect.type !== 'bomb' &&
        effect.type !== 'charm'
      ) {
        return
      }
      const cause =
        effect.type === 'wolf-attack'
          ? 'wolf-attack'
          : effect.type === 'poison'
            ? 'poison'
            : effect.type === 'exile'
              ? 'exile'
              : effect.type === 'shot'
                ? 'shot'
                : effect.type === 'bomb'
                  ? 'bomb'
                  : 'charm'
      const alreadyPending =
        effect.status === 'resolved' &&
        transitionedIdentityKeys.length === 0 &&
        effect.targetIdentityKeys.length > 0
      if (!this.settlementWindow) return
      this.addEvent(
        'settlement-effect-resolved',
        this.settlementWindow.phase === 'night' ? 'night' : 'day',
        {
        effectType: effect.type,
        status:
          effect.status === 'prevented'
            ? 'prevented'
            : alreadyPending
              ? 'additional-cause'
              : 'pending-death',
        targetIdentityIds: effect.targetIdentityKeys,
        transitionedIdentityIds: transitionedIdentityKeys,
        effectId: effect.id,
        settlementWindowId: this.settlementWindow.id,
        deathCauses: effect.status === 'prevented' ? [] : [cause],
        resourceConsumptions: effect.resourceConsumptions.map((item) => ({
          identityId: item.identityKey,
          resourceId: item.resource,
          amount: item.amount,
        })),
        },
      )
    },
    deferQueuedOldRoguePoisonEffects() {
      if (
        !this.settlementWindow ||
        this.settlementWindow.phase !== 'night' ||
        this.settlementWindow.status === 'closed'
      ) {
        return false
      }
      const nextWindow = cloneSettlementWindow(this.settlementWindow)
      const newlyDelayedIdentityKeys: string[] = []
      let changed = false

      nextWindow.effects = nextWindow.effects.filter((effect) => {
        if (effect.type !== 'poison' || effect.status !== 'queued') return true
        const remainingTargets = effect.targetIdentityKeys.filter((identityKey) => {
          if (roleIdForIdentityKey(this, identityKey) !== 'old_rogue') return true
          const alreadyDyingFromAnotherCause = nextWindow.pendingDeaths.some(
            (death) =>
              death.identityKey === identityKey &&
              death.causes.some((cause) => cause !== 'poison'),
          )
          const hasEffectiveWolfAttack = nextWindow.effects.some(
            (otherEffect) =>
              otherEffect.type === 'wolf-attack' &&
              otherEffect.status !== 'prevented' &&
              otherEffect.status !== 'skipped' &&
              !otherEffect.preventedByEffectId &&
              otherEffect.targetIdentityKeys.includes(identityKey),
          )
          if (alreadyDyingFromAnotherCause || hasEffectiveWolfAttack) return true

          changed = true
          if (
            !this.delayedOldRogueDeaths.some(
              (death) => death.identityKey === identityKey && death.cause === 'poison',
            )
          ) {
            this.delayedOldRogueDeaths.push({
              identityKey,
              cause: 'poison',
              diesAfterSpeechOnRound: this.round,
            })
            newlyDelayedIdentityKeys.push(identityKey)
          }
          return false
        })
        effect.targetIdentityKeys = remainingTargets
        return remainingTargets.length > 0
      })

      if (!changed) return false
      this.settlementWindow = nextWindow
      for (const identityKey of newlyDelayedIdentityKeys) {
        this.addEvent('old-rogue-delayed', 'night', {
          actorIdentityId: identityKey,
          cause: 'poison',
          diesAfterSpeechOnRound: this.round,
        })
      }
      return true
    },
    prepareNextDeathShot() {
      if (this.settlementWindow?.status !== 'awaiting-close') return false
      let wolfBeautyIdentityKey = nextWolfBeautyDeathIdentityKeyFor(this)
      while (wolfBeautyIdentityKey) {
        this.processedDeathSkillIdentityKeys.push(wolfBeautyIdentityKey)
        const targetKey = this.wolfBeautyCharmTargets[wolfBeautyIdentityKey] ?? null
        const targetUnavailable = Boolean(
          targetKey &&
          (this.deadIdentityKeys.includes(targetKey) ||
            this.settlementWindow.committedIdentityKeys.includes(targetKey)),
        )
        const targetImmune = Boolean(
          targetKey && roleIdForIdentityKey(this, targetKey) === 'old_rogue',
        )
        let effectId: string | null = null
        let status: 'queued' | 'immune' | 'unavailable' | 'no-target' = 'no-target'
        if (targetKey && !targetUnavailable && !targetImmune) {
          effectId = `${this.settlementWindow.id}:charm:${this.settlementWindow.effects.length + 1}`
          this.settlementWindow = queueFollowUpSettlementEffect(this.settlementWindow, {
            id: effectId,
            type: 'charm',
            sourceIdentityKeys: [wolfBeautyIdentityKey],
            targetIdentityKeys: [targetKey],
            resourceConsumptions: [],
          })
          status = 'queued'
        } else if (targetImmune) status = 'immune'
        else if (targetUnavailable) status = 'unavailable'
        this.addEvent(
          'wolf-beauty-linked',
          this.settlementWindow.phase === 'night' ? 'night' : 'day',
          {
            actorIdentityId: wolfBeautyIdentityKey,
            targetIdentityId: targetKey,
            status,
            effectId,
            settlementWindowId: this.settlementWindow.id,
          },
        )
        if (status === 'queued') {
          this.step = settlementViewStepFor(this)
          return this.resolveSettlementUntilDecision()
        }
        wolfBeautyIdentityKey = nextWolfBeautyDeathIdentityKeyFor(this)
      }
      if (this.settlementWindow.phase === 'night') {
        this.deferredDawnShotIdentityKeys = [
          ...new Set([
            ...this.deferredDawnShotIdentityKeys,
            ...eligibleDeathShotIdentityKeysFor(this),
          ]),
        ]
        this.currentDeathShotIdentityKey = null
        return false
      }
      let identityKey = nextDeathShotIdentityKeyFor(this)
      if (!identityKey && this.settlementWindow.id.startsWith('settlement-dawn-shot-')) {
        identityKey = this.deferredDawnShotIdentityKeys.shift() ?? null
      }
      this.currentDeathShotIdentityKey = identityKey
      if (!identityKey) return false
      this.step = 'death-shot'
      return true
    },
    resolveSettlementUntilDecision() {
      if (!this.settlementWindow) return false
      this.deferQueuedOldRoguePoisonEffects()
      while (
        this.settlementWindow.status !== 'candidate-decision' &&
        this.settlementWindow.status !== 'awaiting-close' &&
        this.settlementWindow.status !== 'closed'
      ) {
        const resolution = resolveNextSettlementEffect(
          this.settlementWindow,
          detectVictoryCandidateFor(this),
        )
        this.settlementWindow = resolution.window
        if (!resolution.effect) break
        this.recordSettlementEffect(resolution.effect, resolution.transitionedIdentityKeys)
        if (resolution.candidate) {
          this.addEvent('victory-candidate', 'result', {
            winner: resolution.candidate.winner,
            reason: resolution.candidate.reason,
            targetIdentityIds: resolution.candidate.identityKeys,
            decidingEffectId: resolution.candidate.effectId,
            settlementWindowId: this.settlementWindow.id,
          })
        }
      }
      if (this.settlementWindow.status === 'awaiting-close') this.prepareNextDeathShot()
      return true
    },
    confirmDeathShot(seat: number | null) {
      const actorIdentityKey = this.currentDeathShotIdentityKey
      const roleId = actorIdentityKey ? roleIdForIdentityKey(this, actorIdentityKey) : null
      if (
        this.step !== 'death-shot' ||
        !actorIdentityKey ||
        (roleId !== 'hunter' && roleId !== 'wolf_king') ||
        !this.settlementWindow ||
        this.settlementWindow.status !== 'awaiting-close'
      ) {
        return false
      }
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && !targetKey) return false
      this.saveCheckpoint()
      this.processedDeathSkillIdentityKeys.push(actorIdentityKey)
      let effectId: string | null = null
      const resourceConsumptions: Array<{
        identityId: string
        resourceId: 'shot'
        amount: number
      }> = []
      if (targetKey) {
        effectId = `${this.settlementWindow.id}:shot:${this.settlementWindow.effects.length + 1}`
        if (!this.consumeIdentityResource(actorIdentityKey, 'shot')) return false
        resourceConsumptions.push({ identityId: actorIdentityKey, resourceId: 'shot', amount: 1 })
        if (roleIdForIdentityKey(this, targetKey) === 'old_rogue') {
          const diesAfterSpeechOnRound =
            this.settlementWindow.id.startsWith('settlement-dawn-shot-')
              ? this.round
              : this.settlementWindow.phase === 'night'
                ? this.round
                : this.round + 1
          this.delayedOldRogueDeaths.push({
            identityKey: targetKey,
            cause: 'shot',
            diesAfterSpeechOnRound,
          })
          this.addEvent(
            'old-rogue-delayed',
            this.settlementWindow.phase === 'night' ? 'night' : 'day',
            {
              actorIdentityId: targetKey,
              cause: 'shot',
              diesAfterSpeechOnRound,
            },
          )
        } else {
          this.settlementWindow = queueFollowUpSettlementEffect(this.settlementWindow, {
            id: effectId,
            type: 'shot',
            sourceIdentityKeys: [actorIdentityKey],
            targetIdentityKeys: [targetKey],
            resourceConsumptions: [
              { identityKey: actorIdentityKey, resource: 'shot', amount: 1 },
            ],
          })
        }
      }
      this.addEvent('death-shot-decided', this.settlementWindow.phase, {
        actorIdentityId: actorIdentityKey,
        cardId: roleId,
        targetIdentityId: targetKey,
        effectId,
        settlementWindowId: this.settlementWindow.id,
        resourceConsumptions,
      })
      this.currentDeathShotIdentityKey = null
      this.step = settlementViewStepFor(this)
      if (targetKey && this.settlementWindow.status !== 'awaiting-close') {
        return this.resolveSettlementUntilDecision()
      }
      this.prepareNextDeathShot()
      return true
    },
    resolveNight() {
      if (
        !this.settlementWindow ||
        (this.settlementWindow.status !== 'collecting' &&
          this.settlementWindow.status !== 'resolving')
      ) {
        return false
      }
      this.saveCheckpoint()
      if (this.round === 1 && !this.sheriffElectionCompleted) {
        this.step = 'sheriff-election'
        return true
      }
      return this.resolveSettlementUntilDecision()
    },
    continueSettlement() {
      if (this.settlementWindow?.status !== 'candidate-decision') return false
      this.saveCheckpoint()
      const candidate = currentVictoryCandidate(this.settlementWindow)
      this.settlementWindow = continueSettlementAfterCandidate(this.settlementWindow)
      if (candidate) {
        this.addEvent('victory-decision', 'result', {
          decision: 'continue',
          winner: candidate.winner,
          reason: candidate.reason,
          targetIdentityIds: candidate.identityKeys,
          decidingEffectId: candidate.effectId,
          settlementWindowId: this.settlementWindow.id,
        })
      }
      return this.resolveSettlementUntilDecision()
    },
    commitSettlementDeaths(identityKeys?: string[]) {
      if (!this.settlementWindow) return []
      const deaths: DualIdentityDeath[] = []
      const requestedKeys = identityKeys ? new Set(identityKeys) : null
      for (const pending of this.settlementWindow.pendingDeaths) {
        if (requestedKeys && !requestedKeys.has(pending.identityKey)) continue
        const parsed = parseIdentityKey(pending.identityKey)
        if (!parsed) continue
        const roleId =
          parsed.slot === 'god'
            ? this.moderatorRole
            : (this.assignments[parsed.seat]?.[parsed.slot] ?? null)
        if (!roleId) continue
        if (this.deadIdentityKeys.includes(pending.identityKey)) continue
        this.deadIdentityKeys.push(pending.identityKey)
        if (!this.settlementWindow.committedIdentityKeys.includes(pending.identityKey)) {
          this.settlementWindow.committedIdentityKeys.push(pending.identityKey)
        }
        const source: DualIdentityDeath['source'] = pending.causes.includes('poison')
          ? 'poison'
          : pending.causes.includes('exile')
            ? 'exile'
            : pending.causes.includes('shot')
              ? 'shot'
            : pending.causes.includes('bomb')
              ? 'bomb'
              : pending.causes.includes('charm')
                ? 'charm'
                : 'wolf'
        deaths.push({ seat: parsed.seat, slot: parsed.slot, roleId, source })
        if (
          roleId === 'bomb' &&
          source === 'exile' &&
          this.pendingBomb?.sourceIdentityKey !== pending.identityKey
        ) {
          this.pendingBomb = {
            sourceIdentityKey: pending.identityKey,
            voterSeats: [...this.selections.exileVoterSeats],
            detonatesOnRound: this.round + 1,
          }
          this.addEvent('bomb-scheduled', 'day', {
            actorIdentityId: pending.identityKey,
            voterSeats: [...this.selections.exileVoterSeats],
            detonatesOnRound: this.round + 1,
          })
        }
        if (source === 'exile') this.lastExiledIdentityKey = pending.identityKey
      }
      const mergeDeaths = (existing: DualIdentityDeath[]) => [
        ...existing,
        ...deaths.filter(
          (death) =>
            !existing.some(
              (item) => item.seat === death.seat && item.slot === death.slot,
            ),
        ),
      ]
      if (this.settlementWindow.phase === 'night') {
        this.nightDeaths = mergeDeaths(this.nightDeaths)
      } else if (this.settlementWindow.phase === 'day') {
        this.dayDeaths = mergeDeaths(this.dayDeaths)
      }
      return deaths
    },
    finalizeSettlementWindow() {
      if (this.settlementWindow?.status !== 'awaiting-close') return false
      const returnStep =
        this.settlementReturnStep ??
        (this.settlementWindow.phase === 'night' ? 'dawn' : 'day-result')
      this.settlementWindow = closeWindow(this.settlementWindow)
      this.commitSettlementDeaths()
      this.addEvent('settlement-closed', this.settlementWindow.phase, {
        phase: this.settlementWindow.phase,
        deadIdentityIds: this.settlementWindow.closedIdentityKeys,
        settlementWindowId: this.settlementWindow.id,
      })
      this.step = returnStep
      this.settlementReturnStep = null
      this.sheriffTransferFromIdentityKey = null
      return true
    },
    closeSettlementWindow() {
      if (this.settlementWindow?.status !== 'awaiting-close') return false
      if (this.currentDeathShotIdentityKey || this.prepareNextDeathShot()) return false
      const isDawnShotWindow = this.settlementWindow.id.startsWith('settlement-dawn-shot-')
      const sheriffMustTransfer = Boolean(
        this.sheriffIdentityKey &&
        this.settlementWindow.pendingDeaths.some(
          (death) => death.identityKey === this.sheriffIdentityKey,
        ),
      )
      this.saveCheckpoint()
      if (sheriffMustTransfer) {
        this.commitSettlementDeaths(
          this.settlementWindow.pendingDeaths
            .map((death) => death.identityKey)
            .filter((identityKey) => identityKey !== this.sheriffIdentityKey),
        )
        this.sheriffTransferFromIdentityKey = this.sheriffIdentityKey
        this.step = 'sheriff-transfer'
        return true
      }
      const finalized = this.finalizeSettlementWindow()
      if (finalized && isDawnShotWindow) this.continueAfterDawn()
      return finalized
    },
    acceptCandidateVictory() {
      if (this.settlementWindow?.status !== 'candidate-decision') return false
      const candidate = currentVictoryCandidate(this.settlementWindow)
      if (!candidate) return false
      this.saveCheckpoint()
      this.settlementWindow = acceptSettlementCandidate(this.settlementWindow)
      this.commitSettlementDeaths()
      this.addEvent('victory-decision', 'result', {
        decision: 'accept',
        winner: candidate.winner,
        reason: candidate.reason,
        targetIdentityIds: candidate.identityKeys,
        decidingEffectId: candidate.effectId,
        settlementWindowId: this.settlementWindow.id,
      })
      this.completeGame(candidate.winner, candidate.reason)
      return true
    },
    confirmSheriff(seat: number | null) {
      if (this.step !== 'sheriff-election' || this.sheriffElectionCompleted) return false
      if (seat === 1) return false
      if (seat && !activeIdentity(this, seat)) return false
      this.saveCheckpoint()
      this.sheriffSeat = seat
      this.sheriffIdentityKey = seat ? targetIdentityKey(this, seat) : null
      this.sheriffElectionCompleted = true
      this.addEvent('sheriff-decided', 'night', {
        decision: seat ? 'elected' : 'lost',
        targetIdentityId: this.sheriffIdentityKey,
      })
      this.step = 'night-resolve'
      return this.resolveSettlementUntilDecision()
    },
    confirmSheriffTransfer(seat: number | null) {
      const sourceIdentityKey = this.sheriffTransferFromIdentityKey
      if (this.step !== 'sheriff-transfer' || !sourceIdentityKey) return false
      const source = parseIdentityKey(sourceIdentityKey)
      if (!source || seat === 1 || (seat !== null && seat === source.seat)) return false
      const targetKey = seat === null ? null : targetIdentityKey(this, seat)
      if (seat !== null && !targetKey) return false

      this.saveCheckpoint()
      this.sheriffSeat = seat
      this.sheriffIdentityKey = targetKey
      this.addEvent('sheriff-transferred', this.settlementWindow?.phase ?? 'night', {
        decision: targetKey ? 'transferred' : 'destroyed',
        sourceIdentityId: sourceIdentityKey,
        targetIdentityId: targetKey,
      })
      const isDawnShotWindow = Boolean(
        this.settlementWindow?.id.startsWith('settlement-dawn-shot-'),
      )
      const finalized = this.finalizeSettlementWindow()
      if (finalized && isDawnShotWindow) this.continueAfterDawn()
      return finalized
    },
    confirmDawn() {
      if (this.step !== 'dawn') return false
      this.saveCheckpoint()
      this.addEvent('dawn-announced', 'day', {
        deadIdentityIds: this.nightDeaths.map((death) => dualIdentityKey(death.seat, death.slot)),
      })
      if (this.startDeferredDawnShots()) return true
      return this.continueAfterDawn()
    },
    startDeferredDawnShots() {
      if (!this.deferredDawnShotIdentityKeys.length) return false
      this.settlementCounter += 1
      this.settlementWindow = {
        ...createSettlementWindow(
          `settlement-dawn-shot-${this.round}-${this.settlementCounter}`,
          'day',
        ),
        status: 'awaiting-close',
      }
      this.settlementReturnStep = 'dawn-shots'
      this.step = 'dawn-shots'
      return this.prepareNextDeathShot()
    },
    continueAfterDawn() {
      if (this.startPendingBomb()) return true
      this.step = this.dueOldRogueDeaths.length ? 'old-rogue-resolve' : 'day-vote'
      return true
    },
    startPendingBomb() {
      const pending = this.pendingBomb
      if (!pending || pending.detonatesOnRound > this.round) return false
      const targetIdentityKeys = pending.voterSeats.flatMap((seat) => {
        const key = targetIdentityKey(this, seat)
        return key ? [key] : []
      })
      this.pendingBomb = null
      this.settlementCounter += 1
      this.settlementWindow = createSettlementWindow(
        `settlement-bomb-${this.round}-${this.settlementCounter}`,
        'day',
      )
      const effectId = `${this.settlementWindow.id}:bomb`
      this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
        id: effectId,
        type: 'bomb',
        sourceIdentityKeys: [pending.sourceIdentityKey],
        targetIdentityKeys,
        resourceConsumptions: [],
      })
      this.settlementReturnStep = this.dueOldRogueDeaths.length
        ? 'old-rogue-resolve'
        : 'day-vote'
      this.addEvent('bomb-detonated', 'day', {
        actorIdentityId: pending.sourceIdentityKey,
        targetIdentityIds: targetIdentityKeys,
        voterSeats: pending.voterSeats,
        effectId,
        settlementWindowId: this.settlementWindow.id,
      })
      this.step = 'bomb-resolve'
      this.resolveSettlementUntilDecision()
      return true
    },
    resolveDueOldRogueDeaths() {
      const allDue = this.dueOldRogueDeaths
      const due = allDue.filter((death) => {
        if (this.deadIdentityKeys.includes(death.identityKey)) return false
        const parsed = parseIdentityKey(death.identityKey)
        if (!parsed) return false
        const active = activeIdentity(this, parsed.seat)
        return active ? dualIdentityKey(parsed.seat, active.slot) === death.identityKey : false
      })
      if (!allDue.length) {
        this.step = 'day-vote'
        return true
      }
      this.saveCheckpoint()
      const dueKeys = new Set(allDue.map((death) => death.identityKey))
      this.delayedOldRogueDeaths = this.delayedOldRogueDeaths.filter(
        (death) => !dueKeys.has(death.identityKey),
      )
      if (!due.length) {
        this.step = 'day-vote'
        return true
      }
      this.settlementCounter += 1
      this.settlementWindow = createSettlementWindow(
        `settlement-old-rogue-${this.round}-${this.settlementCounter}`,
        'day',
      )
      const grouped = new Map<string, Array<'poison' | 'shot'>>()
      for (const death of due) {
        grouped.set(death.identityKey, [
          ...(grouped.get(death.identityKey) ?? []),
          death.cause,
        ])
      }
      let index = 0
      for (const [identityKey, causes] of grouped) {
        index += 1
        const effectType = causes.includes('poison') ? 'poison' : 'shot'
        this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
          id: `${this.settlementWindow.id}:old-rogue:${index}`,
          type: effectType,
          sourceIdentityKeys: [],
          targetIdentityKeys: [identityKey],
          resourceConsumptions: [],
        })
      }
      this.settlementReturnStep = 'day-vote'
      this.step = 'old-rogue-resolve'
      this.resolveSettlementUntilDecision()
      return true
    },
    confirmExile(seat: number, voterSeats: number[] = []) {
      const targetKey = targetIdentityKey(this, seat)
      if (!targetKey) return false
      if (
        this.dayVoteTieCount === 1 &&
        !this.dayVoteTieCandidateSeats.includes(seat)
      ) {
        return false
      }
      const uniqueVoterSeats = [...new Set(voterSeats)].sort((first, second) => first - second)
      if (uniqueVoterSeats.some((voterSeat) => !this.seatCanVote(voterSeat))) return false
      if (
        this.dayVoteTieCount === 1 &&
        uniqueVoterSeats.some((voterSeat) => this.dayVoteTieCandidateSeats.includes(voterSeat))
      ) {
        return false
      }
      this.saveCheckpoint()
      this.selections.exileTarget = seat
      this.selections.exileTargetIdentityKey = targetKey
      this.selections.exileVoterSeats = uniqueVoterSeats
      this.settlementCounter += 1
      this.settlementWindow = createSettlementWindow(
        `settlement-day-${this.round}-${this.settlementCounter}`,
        'day',
      )
      const exileEffectId = `${this.settlementWindow.id}:exile`
      this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
        id: exileEffectId,
        type: 'exile',
        sourceIdentityKeys: [],
        targetIdentityKeys: [targetKey],
        resourceConsumptions: [],
      })
      this.addEvent('exile-targeted', 'day', {
        targetIdentityId: targetKey,
        voterIdentityIds: uniqueVoterSeats.flatMap((voterSeat) => {
          const identity = activeIdentity(this, voterSeat)
          return identity ? [dualIdentityKey(voterSeat, identity.slot)] : []
        }),
        crowBonusApplied: this.crowMarkedSeatForToday === seat,
        effectId: exileEffectId,
        settlementWindowId: this.settlementWindow.id,
      })
      this.settlementReturnStep = 'day-result'
      if (
        !this.sequencePrinceUsed &&
        this.sequencePrinceOfferedRound !== this.round &&
        roleIsActive(this, 'sequence_prince')
      ) {
        this.sequencePrinceOfferedRound = this.round
        this.step = 'sequence-prince-decision'
        return true
      }
      this.continueExileBeforeSettlement()
      return true
    },
    confirmExileTie(tiedSeats: number[]) {
      if (this.step !== 'day-vote' || this.dayVoteTieCount >= 2) return false
      const uniqueSeats = [...new Set(tiedSeats)].sort((first, second) => first - second)
      if (uniqueSeats.length < 2) return false
      if (uniqueSeats.some((seat) => !targetIdentityKey(this, seat))) return false
      if (
        this.dayVoteTieCount === 1 &&
        uniqueSeats.some((seat) => !this.dayVoteTieCandidateSeats.includes(seat))
      ) {
        return false
      }
      this.saveCheckpoint()
      const attempt = (this.dayVoteTieCount + 1) as 1 | 2
      const tiedIdentityIds = uniqueSeats.flatMap((seat) => {
        const identityKey = targetIdentityKey(this, seat)
        return identityKey ? [identityKey] : []
      })
      this.dayVoteTieCount = attempt
      this.selections.exileTarget = null
      this.selections.exileTargetIdentityKey = null
      this.selections.exileVoterSeats = []
      this.addEvent('exile-tied', 'day', {
        tiedIdentityIds,
        attempt,
        decision: attempt === 1 ? 'revote' : 'no-exile',
      })
      if (attempt === 1) {
        this.dayVoteTieCandidateSeats = uniqueSeats
        this.step = 'day-vote'
      } else {
        this.dayVoteTieCandidateSeats = []
        this.settlementWindow = null
        this.settlementReturnStep = null
        this.step = 'day-result'
      }
      return true
    },
    continueExileBeforeSettlement() {
      const targetKey = this.selections.exileTargetIdentityKey
      if (!targetKey || !this.settlementWindow) return false
      if (roleIdForIdentityKey(this, targetKey) === 'idiot') {
        const exileEffect = this.settlementWindow.effects.find((effect) => effect.type === 'exile')
        if (!exileEffect) return false
        if (this.revealedIdiotIdentityKeys.includes(targetKey)) {
          this.settlementWindow = preventSettlementEffect(
            this.settlementWindow,
            exileEffect.id,
            `idiot-revealed:${targetKey}`,
          )
        } else {
          this.step = 'idiot-reveal'
          return true
        }
      }
      this.step = 'day-result'
      return this.resolveSettlementUntilDecision()
    },
    confirmSequencePrince(use: boolean) {
      const targetKey = this.selections.exileTargetIdentityKey
      if (
        this.step !== 'sequence-prince-decision' ||
        !targetKey ||
        !this.settlementWindow ||
        this.sequencePrinceUsed
      ) {
        return false
      }
      this.saveCheckpoint()
      const actors = activeIdentityKeysForRole(this, 'sequence_prince')
      this.addEvent('sequence-prince-decided', 'day', {
        actorIdentityIds: actors,
        decision: use ? 'revote' : 'keep-result',
        originalTargetIdentityId: targetKey,
      })
      if (use) {
        this.sequencePrinceUsed = true
        this.settlementWindow = null
        this.settlementReturnStep = null
        this.selections.exileTarget = null
        this.selections.exileTargetIdentityKey = null
        this.selections.exileVoterSeats = []
        this.step = 'day-vote'
        return true
      }
      return this.continueExileBeforeSettlement()
    },
    confirmIdiotReveal(reveal: boolean) {
      const targetKey = this.selections.exileTargetIdentityKey
      if (this.step !== 'idiot-reveal' || !targetKey || !this.settlementWindow) return false
      const exileEffect = this.settlementWindow.effects.find((effect) => effect.type === 'exile')
      if (!exileEffect || roleIdForIdentityKey(this, targetKey) !== 'idiot') return false
      this.saveCheckpoint()
      if (reveal) {
        this.revealedIdiotIdentityKeys.push(targetKey)
        this.noVoteIdentityKeys.push(targetKey)
        this.settlementWindow = preventSettlementEffect(
          this.settlementWindow,
          exileEffect.id,
          `idiot-reveal:${targetKey}`,
        )
      }
      this.addEvent('idiot-reveal-decided', 'day', {
        actorIdentityId: targetKey,
        decision: reveal ? 'reveal' : 'accept-exile',
        exileEffectId: exileEffect.id,
      })
      this.step = 'day-result'
      return this.resolveSettlementUntilDecision()
    },
    beginNextRound() {
      if (this.settlementWindow?.phase === 'day' && this.settlementWindow.status !== 'closed') {
        return false
      }
      this.saveCheckpoint()
      this.round += 1
      this.step = 'night-intro'
      this.selections = freshSelections()
      this.nightDeaths = []
      this.dayDeaths = []
      this.dayVoteTieCount = 0
      this.dayVoteTieCandidateSeats = []
    },
    finishMock() {
      this.saveCheckpoint()
      const reason: DualGameResultReason = { code: 'manual-mock-complete' }
      this.addEvent('mock-completed', 'result', {})
      this.result = {
        winner: 'ongoing',
        reason,
        rounds: this.round,
        events: this.events.map(cloneEvent),
      }
      this.step = 'game-over'
    },
    adminUpdateIdentity(
      seat: number,
      slot: DualPlayerIdentitySlot,
      roleId: DualRoleId,
      alive: boolean,
    ) {
      if (seat !== 1 && !this.assignments[seat]) return false
      this.saveCheckpoint()
      const previous = seat === 1 ? this.moderatorRole : this.assignments[seat]![slot]
      if (seat === 1) this.moderatorRole = roleId
      else this.assignments[seat]![slot] = roleId
      const identitySlot: DualIdentitySlot = seat === 1 ? 'god' : slot
      const key = dualIdentityKey(seat, identitySlot)
      delete this.identityResources[key]
      reconcileIdentityResources(this)
      this.deadIdentityKeys = alive
        ? this.deadIdentityKeys.filter((item) => item !== key)
        : [...new Set([...this.deadIdentityKeys, key])]
      this.addEvent('admin-identity-updated', 'admin', {
        identityId: key,
        slot: identitySlot,
        previousCardId: previous,
        cardId: roleId,
        alive,
      })
      if (this.identityConfirmed) {
        const winner = determineWinner(this)
        if (winner) {
          this.completeGame(
            winner,
            winner === 'good'
              ? { code: 'admin-all-wolves-dead' }
              : { code: 'admin-no-gold-baby-alive' },
          )
        }
      }
      return true
    },
    replaySameConfig() {
      const config = cloneConfig(this.config)
      this.$reset()
      this.config = config
      this.configConfirmed = true
      this.assignments = emptyAssignments(config.participantCount)
    },
  },
})
