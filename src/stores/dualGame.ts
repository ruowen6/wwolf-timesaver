import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import type {
  ActiveIdentity,
  DualCardLifecycle,
  DualCardResourceId,
  DualCamp,
  DualDecisiveVictory,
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
  DualWinner,
} from '@/domain/dualGame'
import { dualIdentityKey } from '@/domain/dualGame'
import {
  cardCanSelfExplode,
  cardHasDeathSkill,
  dualRoleById,
  dualRoleOrder,
  isGoldBabyCombination,
} from '@/domain/dualCards'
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
  SuspendedNight,
} from '@/domain/dualSettlement'
import { firstDualBoardNightOrder, wolfBeautyNightStep } from '@/domain/dualNightOrder'
import { canTriggerShotSkill } from '@/domain/dualDeathSkills'
import {
  createSheriffElection,
  explosionsThatSwallowBadge,
  outcomeOfVote,
  outcomeWithoutVote,
  type DualSheriffElection,
} from '@/domain/dualSheriffElection'
import { countableBallots, countVotes, isCompleteVote, tallyDayVote } from '@/domain/dualVoting'
import type {
  DualBallot,
  DualVoteCandidate,
  DualVoteCount,
  DualVoteRecord,
  DualVoteTotal,
} from '@/domain/dualVoting'
import {
  acceptSettlementCandidate,
  cloneSettlementWindow,
  closeSettlementWindow as closeWindow,
  continueSettlementAfterCandidate,
  createSettlementWindow,
  currentVictoryCandidate,
  effectHitDeadCard,
  mergeSuspendedNights,
  preventSettlementEffect,
  queueFollowUpSettlementEffect,
  queueSettlementEffect,
  resolveNextSettlementEffect,
  terminateSettlementWindow,
} from '@/domain/dualSettlement'

export interface DualSnapshot {
  identityConfirmed: boolean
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
  sheriffElection: DualSheriffElection
  sheriffTransferFromIdentityKey: string | null
  identityResources: Record<string, Partial<Record<DualCardResourceId, number>>>
  elderLastTargetByIdentity: Record<string, number>
  silencedSeat: number | null
  silencedRound: number | null
  /** Silences from earlier nights whose day was cut short during the sheriff election. */
  carriedSilencedSeats: number[]
  crowLastTargetByIdentity: Record<string, number>
  crowMarkedSeat: number | null
  crowMarkedRound: number | null
  hiddenWolfLearnedRoles: Record<string, DualRoleId>
  wolfBeautyCharmTargets: Record<string, string>
  lastExiledIdentityKey: string | null
  currentDeathShotIdentityKey: string | null
  /** Death skills still waiting for their turn; their lower cards stay dormant until then. */
  deferredDeathSkillIdentityKeys: string[]
  processedDeathSkillIdentityKeys: string[]
  revealedIdiotIdentityKeys: string[]
  noVoteIdentityKeys: string[]
  sequencePrinceUsed: boolean
  sequencePrinceOfferedRound: number | null
  dayVoteTieCount: number
  dayVoteTieCandidateSeats: number[]
  /** The ballots as entered, kept so that going back does not lose them. */
  dayVoteBallots: DualBallot[]
  dayVoteRecord: DualVoteRecord | null
  pendingBomb: PendingBomb | null
  delayedOldRogueDeaths: DelayedOldRogueDeath[]
  settlementReturnStep: DualGameStep | null
  settlementWindow: SettlementWindow | null
  /** Nights that cannot be settled yet because the sheriff election was interrupted. */
  suspendedNights: SuspendedNight[]
  /** The target a self-exploded wolf named for the night of `round`, read out only that night. */
  knifeHint: { seat: number; round: number } | null
  settlementCounter: number
  decisiveVictory: DualDecisiveVictory | null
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

export interface DualGameState extends DualSnapshot {
  configConfirmed: boolean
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

const cloneJson = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value)) as Value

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

/** Includes roles that Super Admin brought in after the match was configured. */
const roleIsInPlay = (state: DualGameState, roleId: DualRoleId) =>
  state.config.cardCounts[roleId] > 0 || assignmentCount(state, roleId) > 0

const usesFirstBoardNightFlow = (state: DualGameState) =>
  ['wolf_beauty', 'hidden_wolf', 'crow', 'gravedigger', 'sequence_prince', 'bomb', 'idiot', 'old_rogue'].some(
    (roleId) => roleIsInPlay(state, roleId as DualRoleId),
  )

export const createDualGameState = (): DualGameState => ({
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
  sheriffElection: createSheriffElection(),
  sheriffTransferFromIdentityKey: null,
  identityResources: {},
  elderLastTargetByIdentity: {},
  silencedSeat: null,
  silencedRound: null,
  carriedSilencedSeats: [],
  crowLastTargetByIdentity: {},
  crowMarkedSeat: null,
  crowMarkedRound: null,
  hiddenWolfLearnedRoles: {},
  wolfBeautyCharmTargets: {},
  lastExiledIdentityKey: null,
  currentDeathShotIdentityKey: null,
  deferredDeathSkillIdentityKeys: [],
  processedDeathSkillIdentityKeys: [],
  revealedIdiotIdentityKeys: [],
  noVoteIdentityKeys: [],
  sequencePrinceUsed: false,
  sequencePrinceOfferedRound: null,
  dayVoteTieCount: 0,
  dayVoteTieCandidateSeats: [],
  dayVoteBallots: [],
  dayVoteRecord: null,
  pendingBomb: null,
  delayedOldRogueDeaths: [],
  settlementReturnStep: null,
  settlementWindow: null,
  suspendedNights: [],
  knifeHint: null,
  settlementCounter: 0,
  decisiveVictory: null,
  events: [],
  eventCounter: 0,
  result: null,
  history: [],
})

const activeIdentity = (
  state: Pick<
    DualGameState,
    | 'assignments'
    | 'moderatorRole'
    | 'deadIdentityKeys'
    | 'deferredDeathSkillIdentityKeys'
    | 'identityConfirmed'
    | 'settlementWindow'
    | 'sheriffTransferFromIdentityKey'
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
  // The upper card is only fully gone once its death skill and the badge are settled.
  if (
    state.deferredDeathSkillIdentityKeys.includes(upperKey) ||
    state.sheriffTransferFromIdentityKey === upperKey
  ) {
    return null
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

const voteCandidatesFor = (state: DualGameState, seats: number[]): DualVoteCandidate[] =>
  seats.flatMap((seat) => {
    const identityId = targetIdentityKey(state, seat)
    return identityId ? [{ seat, identityId }] : []
  })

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

const canWolfPierceFor = (state: DualGameState) =>
  state.config.variants.wolfPiercing &&
  Object.entries(state.assignments).some(([seat, assignment]) => {
    if (!assignment.upper || !assignment.lower) return false
    return (
      dualRoleById[assignment.upper].defaultCategory === 'wolf' &&
      dualRoleById[assignment.lower].defaultCategory === 'wolf' &&
      activeWolfSeatsFor(state).includes(Number(seat))
    )
  })

/** The lower card that piercing would also kill, or null when this seat cannot be pierced. */
const pierceTargetKeyFor = (state: DualGameState, seat: number) => {
  if (!canWolfPierceFor(state)) return null
  if (targetIdentityKey(state, seat) !== dualIdentityKey(seat, 'upper')) return null
  const lowerKey = dualIdentityKey(seat, 'lower')
  return state.deadIdentityKeys.includes(lowerKey) ? null : lowerKey
}

const pierceEffectSuffix = ':wolf-pierce'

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
  if (!definition.roleIds.some((roleId) => roleIsInPlay(state, roleId))) return false
  // Once registration is complete, a changed count means Super Admin changed a card.
  const needsRegistration =
    !state.identityConfirmed &&
    definition.roleIds.some(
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
  roleIsInPlay(state, 'wolf_beauty')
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
  if (
    state.settlementWindow?.id.startsWith('settlement-dawn-shot-') ||
    state.settlementWindow?.id.startsWith('settlement-admin-')
  ) {
    return 'dawn-shots'
  }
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
    const otherNightCauses = (death.otherNightCauses ?? []).filter(
      (cause) => cause !== 'poison' || !state.config.variants.laterNightPoisonAllowsShot,
    )
    if (
      canTriggerShotSkill({
        skill: roleId === 'hunter' ? 'hunter' : 'wolf-king',
        causes: [...death.causes, ...otherNightCauses],
        bombAllowsShot: state.config.variants.bombDeathAllowsSkills,
        charmAllowsShot: state.config.variants.charmDeathAllowsShot,
        adminAllowsShot: null,
      })
    ) {
      eligible.push(death.identityKey)
    }
  }
  return eligible
}

const hasEffectiveWolfAttack = (window: SettlementWindow, identityKey: string) =>
  window.effects.some(
    (effect) =>
      effect.type === 'wolf-attack' &&
      effect.status !== 'prevented' &&
      effect.status !== 'skipped' &&
      !effect.preventedByEffectId &&
      effect.targetIdentityKeys.includes(identityKey),
  )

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
      )?.identityKey ??
    state.deferredDeathSkillIdentityKeys.find(
      (identityKey) =>
        roleIdForIdentityKey(state, identityKey) === 'wolf_beauty' &&
        !state.processedDeathSkillIdentityKeys.includes(identityKey),
    ) ??
    null
  )
}

/**
 * The charm takes the card that is in play when Wolf Beauty dies. If the charmed card was already
 * gone by then, that is the player's lower card, once it has been enabled.
 */
const charmVictimIdentityKeyFor = (state: DualGameState, charmedKey: string): string => {
  const charmed = parseIdentityKey(charmedKey)
  if (
    !charmed ||
    !state.deadIdentityKeys.includes(charmedKey) ||
    state.settlementWindow?.committedIdentityKeys.includes(charmedKey)
  ) {
    return charmedKey
  }
  return targetIdentityKey(state, charmed.seat) ?? charmedKey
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
  const good =
    (state.identityConfirmed || wolves.length > 0) &&
    wolves.every((key) => deadIdentityKeys.includes(key))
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

/** Super Admin can kill the sheriff outside a settlement; the badge then still has to move. */
const sheriffCardIsDead = (state: DualGameState) =>
  Boolean(state.sheriffIdentityKey && state.deadIdentityKeys.includes(state.sheriffIdentityKey))

/** Dead cards plus those already dying in the open settlement window. */
const deadOrDyingKeys = (state: DualGameState) => [
  ...state.deadIdentityKeys,
  ...(state.settlementWindow && state.settlementWindow.status !== 'closed'
    ? state.settlementWindow.pendingDeaths.map((death) => death.identityKey)
    : []),
]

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
  state: createDualGameState,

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
    /** Last night's silence plus the ones carried over from days that were cut short. */
    silencedSeatsForToday: (state): number[] => {
      const seats = new Set(state.carriedSilencedSeats)
      if (state.silencedRound === state.round && state.silencedSeat) seats.add(state.silencedSeat)
      return [...seats].sort((first, second) => first - second)
    },
    crowMarkedSeatForToday: (state): number | null =>
      state.crowMarkedRound === state.round ? state.crowMarkedSeat : null,
    currentDeathShotCardId: (state): 'hunter' | 'wolf_king' | null => {
      if (!state.currentDeathShotIdentityKey) return null
      const roleId = roleIdForIdentityKey(state, state.currentDeathShotIdentityKey)
      return roleId === 'hunter' || roleId === 'wolf_king' ? roleId : null
    },
    /** The moderator (seat 1) never votes, but can still be voted out. */
    seatCanVote:
      (state) =>
      (seat: number): boolean => {
        if (seat === 1) return false
        const identity = activeIdentity(state, seat)
        return Boolean(
          identity && !state.noVoteIdentityKeys.includes(dualIdentityKey(seat, identity.slot)),
        )
      },
    dayVoteVoterSeats(state): number[] {
      return allSeatsFor(state).filter(
        (seat) =>
          this.seatCanVote(seat) &&
          !(state.dayVoteTieCount === 1 && state.dayVoteTieCandidateSeats.includes(seat)),
      )
    },
    dayVoteCandidateSeats: (state): number[] =>
      allSeatsFor(state).filter(
        (seat) =>
          activeIdentity(state, seat) !== null &&
          (state.dayVoteTieCount !== 1 || state.dayVoteTieCandidateSeats.includes(seat)),
      ),
    countableDayBallots(state): DualBallot[] {
      return countableBallots(
        state.dayVoteBallots,
        this.dayVoteVoterSeats,
        this.dayVoteCandidateSeats,
      )
    },
    /** Counts ballots without recording them, for the live total while votes are entered. */
    tallyBallots(state) {
      return (ballots: DualBallot[]): DualVoteRecord =>
        tallyDayVote({
          stage: state.dayVoteTieCount === 1 ? 'pk' : 'first',
          ballots,
          candidates: voteCandidatesFor(state, this.dayVoteCandidateSeats),
          sheriffSeat: state.sheriffSeat,
          crowMarkedSeat: this.crowMarkedSeatForToday,
        })
    },
    /** Still true when a night interrupts the election, so the next morning returns to it. */
    sheriffElectionPending: (state): boolean =>
      state.config.variants.sheriffElection && !state.sheriffElectionCompleted,
    /** Who can be elected right now: the PK stage, or everyone still running. */
    sheriffCandidateSeats: (state): number[] => {
      const { enrolledSeats, withdrawnSeats, explodedSeats, pkSeats } = state.sheriffElection
      const running = pkSeats.length
        ? pkSeats
        : enrolledSeats.filter((seat) => !withdrawnSeats.includes(seat))
      return running.filter(
        (seat) => activeIdentity(state, seat) !== null && !explodedSeats.includes(seat),
      )
    },
    /** First round: only seats that never ran. PK: everyone else. Never an exploded wolf. */
    sheriffVoterSeats(state): number[] {
      const { enrolledSeats, explodedSeats, pkSeats } = state.sheriffElection
      const excluded = [...(pkSeats.length ? pkSeats : enrolledSeats), ...explodedSeats]
      return allSeatsFor(state).filter((seat) => this.seatCanVote(seat) && !excluded.includes(seat))
    },
    sheriffBallots(state): DualBallot[] {
      return countableBallots(
        state.sheriffElection.ballots,
        this.sheriffVoterSeats,
        this.sheriffCandidateSeats,
      )
    },
    /** One vote each: there is no sheriff yet, and the crow only affects exile votes. */
    countSheriffBallots(state) {
      return (ballots: DualBallot[]): DualVoteCount =>
        countVotes({
          stage: state.sheriffElection.pkSeats.length ? 'pk' : 'first',
          ballots,
          candidates: voteCandidatesFor(state, this.sheriffCandidateSeats),
        })
    },
    /** Wolves that may self-explode now: during speeches only, never during a vote. */
    selfExplodeSeats: (state): number[] => {
      const inElection =
        state.step === 'sheriff-election' && state.sheriffElection.stage === 'speeches'
      if (!inElection && state.step !== 'day-speech') return []
      return allSeatsFor(state).filter((seat) => {
        const identity = activeIdentity(state, seat)
        if (!identity || !cardCanSelfExplode(identity.roleId)) return false
        return !inElection || !state.sheriffElection.explodedSeats.includes(seat)
      })
    },
    /** Every seat the wolves can attack tonight, including the lower card of the exploding wolf. */
    knifeHintSeatsFor:
      (state) =>
      (explodingSeat: number): number[] =>
        allSeatsFor(state).filter((seat) => {
          const identity = activeIdentity(state, seat)
          if (seat !== explodingSeat) return identity !== null
          return (
            identity?.slot === 'upper' &&
            !state.deadIdentityKeys.includes(dualIdentityKey(seat, 'lower'))
          )
        }),
    knifeHintForTonight: (state): number | null =>
      state.knifeHint?.round === state.round ? state.knifeHint.seat : null,
    /**
     * What the moderator announces at dawn, one entry per night. Only cards that died on the
     * first night get last words.
     */
    nightDeathReports: (
      state,
    ): Array<{ night: number; deaths: DualIdentityDeath[]; lastWords: boolean }> =>
      (state.settlementWindow?.nights ?? [state.round]).map((night) => ({
        night,
        deaths: state.nightDeaths.filter((death) => (death.night ?? state.round) === night),
        lastWords: night === 1,
      })),
    sequencePrinceCanAct: (state): boolean =>
      !state.sequencePrinceUsed &&
      state.sequencePrinceOfferedRound !== state.round &&
      roleIsActive(state, 'sequence_prince'),
    dueOldRogueDeaths: (state): DelayedOldRogueDeath[] =>
      state.delayedOldRogueDeaths.filter(
        (death) =>
          death.diesAfterSpeechOnRound <= state.round &&
          !state.deadIdentityKeys.includes(death.identityKey),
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
    canPierceSeat:
      (state) =>
      (seat: number): boolean =>
        pierceTargetKeyFor(state, seat) !== null,
    piercedIdentityKey: (state): string | null =>
      state.settlementWindow?.effects.find((effect) => effect.id.endsWith(pierceEffectSuffix))
        ?.targetIdentityKeys[0] ?? null,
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
    /** Replaces the whole match with a saved one that has already been validated. */
    restore(state: DualGameState) {
      Object.assign(this.$state, { ...state, history: state.history.map((item) => markRaw(item)) })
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
      this.completePendingHiddenWolfLearning()
      return true
    },
    /** Fills in a card the hidden wolf learned before its role had been registered. */
    completePendingHiddenWolfLearning() {
      for (const event of this.events) {
        if (event.type !== 'hidden-wolf-learned') continue
        const { actorIdentityIds, targetIdentityId, learnedCardId } = event.payload
        if (!targetIdentityId || learnedCardId) continue
        const roleId = roleIdForIdentityKey(this, targetIdentityId)
        if (!roleId) continue
        event.payload.learnedCardId = roleId
        for (const identityKey of actorIdentityIds) {
          this.hiddenWolfLearnedRoles[identityKey] = roleId
        }
      }
    },
    resetIdentities() {
      this.assignments = emptyAssignments(this.config.participantCount)
      this.moderatorRole = null
      this.goldBabyMarkers = []
      this.identityConfirmed = false
      this.deadIdentityKeys = []
      this.settlementWindow = null
      this.suspendedNights = []
      this.knifeHint = null
      this.settlementCounter = 0
      this.decisiveVictory = null
      this.identityResources = {}
      this.elderLastTargetByIdentity = {}
      this.silencedSeat = null
      this.silencedRound = null
      this.carriedSilencedSeats = []
      this.crowLastTargetByIdentity = {}
      this.crowMarkedSeat = null
      this.crowMarkedRound = null
      this.hiddenWolfLearnedRoles = {}
      this.wolfBeautyCharmTargets = {}
      this.lastExiledIdentityKey = null
      this.currentDeathShotIdentityKey = null
      this.deferredDeathSkillIdentityKeys = []
      this.processedDeathSkillIdentityKeys = []
      this.revealedIdiotIdentityKeys = []
      this.noVoteIdentityKeys = []
      this.sequencePrinceUsed = false
      this.sequencePrinceOfferedRound = null
      this.dayVoteTieCount = 0
      this.dayVoteTieCandidateSeats = []
      this.dayVoteBallots = []
      this.dayVoteRecord = null
      this.pendingBomb = null
      this.delayedOldRogueDeaths = []
      this.settlementReturnStep = null
      this.sheriffSeat = null
      this.sheriffIdentityKey = null
      this.sheriffElectionCompleted = false
      this.sheriffElection = createSheriffElection()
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
        identityConfirmed: this.identityConfirmed,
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
        sheriffElection: cloneJson(this.sheriffElection),
        sheriffTransferFromIdentityKey: this.sheriffTransferFromIdentityKey,
        identityResources: cloneIdentityResources(this.identityResources),
        elderLastTargetByIdentity: { ...this.elderLastTargetByIdentity },
        silencedSeat: this.silencedSeat,
        silencedRound: this.silencedRound,
        carriedSilencedSeats: [...this.carriedSilencedSeats],
        crowLastTargetByIdentity: { ...this.crowLastTargetByIdentity },
        crowMarkedSeat: this.crowMarkedSeat,
        crowMarkedRound: this.crowMarkedRound,
        hiddenWolfLearnedRoles: { ...this.hiddenWolfLearnedRoles },
        wolfBeautyCharmTargets: { ...this.wolfBeautyCharmTargets },
        lastExiledIdentityKey: this.lastExiledIdentityKey,
        currentDeathShotIdentityKey: this.currentDeathShotIdentityKey,
        deferredDeathSkillIdentityKeys: [...this.deferredDeathSkillIdentityKeys],
        processedDeathSkillIdentityKeys: [...this.processedDeathSkillIdentityKeys],
        revealedIdiotIdentityKeys: [...this.revealedIdiotIdentityKeys],
        noVoteIdentityKeys: [...this.noVoteIdentityKeys],
        sequencePrinceUsed: this.sequencePrinceUsed,
        sequencePrinceOfferedRound: this.sequencePrinceOfferedRound,
        dayVoteTieCount: this.dayVoteTieCount,
        dayVoteTieCandidateSeats: [...this.dayVoteTieCandidateSeats],
        dayVoteBallots: this.dayVoteBallots.map((ballot) => ({ ...ballot })),
        dayVoteRecord: this.dayVoteRecord ? cloneJson(this.dayVoteRecord) : null,
        pendingBomb: this.pendingBomb
          ? { ...this.pendingBomb, voterSeats: [...this.pendingBomb.voterSeats] }
          : null,
        delayedOldRogueDeaths: this.delayedOldRogueDeaths.map((death) => ({ ...death })),
        settlementReturnStep: this.settlementReturnStep,
        settlementWindow: this.settlementWindow
          ? cloneSettlementWindow(this.settlementWindow)
          : null,
        suspendedNights: cloneJson(this.suspendedNights),
        knifeHint: this.knifeHint ? { ...this.knifeHint } : null,
        settlementCounter: this.settlementCounter,
        decisiveVictory: this.decisiveVictory ? { ...this.decisiveVictory } : null,
        events: this.events.map(cloneEvent),
        eventCounter: this.eventCounter,
        result: this.result ? cloneResult(this.result) : null,
      }
      // Snapshots never change, so keep them out of Vue's deep reactivity.
      this.history.push(markRaw(snapshot))
    },
    undo() {
      const snapshot = this.history.pop()
      if (!snapshot) return false
      this.identityConfirmed = snapshot.identityConfirmed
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
      this.sheriffElection = cloneJson(snapshot.sheriffElection)
      this.sheriffTransferFromIdentityKey = snapshot.sheriffTransferFromIdentityKey
      this.identityResources = cloneIdentityResources(snapshot.identityResources)
      this.elderLastTargetByIdentity = { ...snapshot.elderLastTargetByIdentity }
      this.silencedSeat = snapshot.silencedSeat
      this.silencedRound = snapshot.silencedRound
      this.carriedSilencedSeats = [...snapshot.carriedSilencedSeats]
      this.crowLastTargetByIdentity = { ...snapshot.crowLastTargetByIdentity }
      this.crowMarkedSeat = snapshot.crowMarkedSeat
      this.crowMarkedRound = snapshot.crowMarkedRound
      this.hiddenWolfLearnedRoles = { ...snapshot.hiddenWolfLearnedRoles }
      this.wolfBeautyCharmTargets = { ...snapshot.wolfBeautyCharmTargets }
      this.lastExiledIdentityKey = snapshot.lastExiledIdentityKey
      this.currentDeathShotIdentityKey = snapshot.currentDeathShotIdentityKey
      this.deferredDeathSkillIdentityKeys = [...snapshot.deferredDeathSkillIdentityKeys]
      this.processedDeathSkillIdentityKeys = [...snapshot.processedDeathSkillIdentityKeys]
      this.revealedIdiotIdentityKeys = [...snapshot.revealedIdiotIdentityKeys]
      this.noVoteIdentityKeys = [...snapshot.noVoteIdentityKeys]
      this.sequencePrinceUsed = snapshot.sequencePrinceUsed
      this.sequencePrinceOfferedRound = snapshot.sequencePrinceOfferedRound
      this.dayVoteTieCount = snapshot.dayVoteTieCount
      this.dayVoteTieCandidateSeats = [...snapshot.dayVoteTieCandidateSeats]
      this.dayVoteBallots = snapshot.dayVoteBallots.map((ballot) => ({ ...ballot }))
      this.dayVoteRecord = snapshot.dayVoteRecord ? cloneJson(snapshot.dayVoteRecord) : null
      this.pendingBomb = snapshot.pendingBomb
        ? { ...snapshot.pendingBomb, voterSeats: [...snapshot.pendingBomb.voterSeats] }
        : null
      this.delayedOldRogueDeaths = snapshot.delayedOldRogueDeaths.map((death) => ({ ...death }))
      this.settlementReturnStep = snapshot.settlementReturnStep
      this.settlementWindow = snapshot.settlementWindow
        ? cloneSettlementWindow(snapshot.settlementWindow)
        : null
      this.suspendedNights = cloneJson(snapshot.suspendedNights)
      this.knifeHint = snapshot.knifeHint ? { ...snapshot.knifeHint } : null
      this.settlementCounter = snapshot.settlementCounter
      this.decisiveVictory = snapshot.decisiveVictory ? { ...snapshot.decisiveVictory } : null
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
    confirmWolfTarget(seat: number | null, pierce = false) {
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && (!targetKey || !wolfRoleIsActive(this))) return false
      const pierceKey = seat && pierce ? pierceTargetKeyFor(this, seat) : null
      if (pierce && !pierceKey) return false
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
        if (pierceKey) {
          this.settlementWindow = queueSettlementEffect(this.settlementWindow, {
            id: `${this.settlementWindow.id}${pierceEffectSuffix}`,
            type: 'wolf-attack',
            sourceIdentityKeys: activeWolfIdentityKeysFor(this),
            targetIdentityKeys: [pierceKey],
            resourceConsumptions: [],
          })
        }
      }
      const actorIdentityIds = activeWolfIdentityKeysFor(this)
      if (targetKey && this.settlementWindow) {
        this.addEvent('wolf-targeted', 'night', {
          actorIdentityIds,
          targetIdentityId: targetKey,
          ...(pierceKey ? { piercedIdentityId: pierceKey } : {}),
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
      if (
        seat &&
        !this.config.variants.wolfBeautyMayRepeatCharm &&
        // A night without a charm clears the entry, so this is always last night's target.
        actorIdentityKeys.some(
          (identityKey) =>
            parseIdentityKey(this.wolfBeautyCharmTargets[identityKey] ?? '')?.seat === seat,
        )
      ) {
        return false
      }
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
      // The antidote saves one card. Against piercing it saves the lower one.
      const targetKey = this.piercedIdentityKey ?? this.selections.wolfTargetIdentityKey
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
          (effect) =>
            effect.type === 'wolf-attack' && effect.targetIdentityKeys.includes(targetKey),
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
        const alreadyHitByWolf = [
          ...this.suspendedNights.map(({ window }) => window),
          this.settlementWindow,
        ].some((window) => hasEffectiveWolfAttack(window, targetKey))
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
        for (const identityKey of actorIdentityKeys) {
          delete this.elderLastTargetByIdentity[identityKey]
        }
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
        for (const identityKey of actorIdentityKeys) {
          delete this.crowLastTargetByIdentity[identityKey]
        }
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
      if (seat && (!targetKey || actorIdentityKeys.length === 0)) return false
      // An unregistered card (normally the seer) is filled in when its role is registered.
      if (seat && !learnedRoleId && this.identityConfirmed) return false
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
    completeGame(winner: DualWinner, reason: DualGameResultReason) {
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
      const diesEarlier = this.settlementWindow.pendingDeaths.some(
        (death) =>
          effect.targetIdentityKeys.includes(death.identityKey) &&
          death.night !== undefined &&
          effect.night !== undefined &&
          death.night < effect.night,
      )
      this.addEvent(
        'settlement-effect-resolved',
        this.settlementWindow.phase === 'night' ? 'night' : 'day',
        {
        effectType: effect.type,
        status:
          effect.status === 'prevented'
            ? effectHitDeadCard(effect)
              ? 'no-effect'
              : 'prevented'
            : alreadyPending
              ? diesEarlier
                ? 'dying-earlier'
                : 'additional-cause'
              : 'pending-death',
        ...(effect.night === undefined ? {} : { night: effect.night }),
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
          if (alreadyDyingFromAnotherCause || hasEffectiveWolfAttack(nextWindow, identityKey)) {
            return true
          }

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
        const charmedKey = this.wolfBeautyCharmTargets[wolfBeautyIdentityKey] ?? null
        const charmedSelf =
          charmedKey !== null &&
          parseIdentityKey(charmedKey)?.seat === parseIdentityKey(wolfBeautyIdentityKey)?.seat
        const targetKey =
          charmedKey && !charmedSelf ? charmVictimIdentityKeyFor(this, charmedKey) : charmedKey
        const targetUnavailable = Boolean(
          targetKey &&
          (this.deadIdentityKeys.includes(targetKey) ||
            this.settlementWindow.committedIdentityKeys.includes(targetKey)),
        )
        const targetImmune = Boolean(
          targetKey && roleIdForIdentityKey(this, targetKey) === 'old_rogue',
        )
        const skillSuppressed = Boolean(
          !this.config.variants.bombDeathAllowsSkills &&
          this.settlementWindow.pendingDeaths.some(
            (death) =>
              death.identityKey === wolfBeautyIdentityKey && death.causes.includes('bomb'),
          ),
        )
        let effectId: string | null = null
        let status: DualGameEventPayloadMap['wolf-beauty-linked']['status'] = 'no-target'
        if (charmedSelf) status = 'self'
        else if (targetKey && skillSuppressed) status = 'suppressed'
        else if (targetKey && !targetUnavailable && !targetImmune) {
          effectId = `${this.settlementWindow.id}:charm:${this.settlementWindow.effects.length + 1}`
          const night = this.settlementWindow.pendingDeaths.find(
            (death) => death.identityKey === wolfBeautyIdentityKey,
          )?.night
          this.settlementWindow = queueFollowUpSettlementEffect(this.settlementWindow, {
            ...(night === undefined ? {} : { night }),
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
        this.deferredDeathSkillIdentityKeys = [
          ...new Set([
            ...this.deferredDeathSkillIdentityKeys,
            ...eligibleDeathShotIdentityKeysFor(this),
          ]),
        ]
        this.currentDeathShotIdentityKey = null
        return false
      }
      let identityKey = nextDeathShotIdentityKeyFor(this)
      // Shots left from the night never run inside the bomb's own window; see continueAfterDawn.
      if (!identityKey && !this.settlementWindow.id.startsWith('settlement-bomb-')) {
        identityKey =
          this.deferredDeathSkillIdentityKeys.find(
            (key) => !this.processedDeathSkillIdentityKeys.includes(key),
          ) ?? null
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
          this.markDecisiveVictory(resolution.candidate.winner, resolution.candidate.reason)
        }
      }
      if (this.settlementWindow.status === 'awaiting-close') this.prepareNextDeathShot()
      return true
    },
    /** Call right after recording a victory candidate; only the first one is decisive. */
    markDecisiveVictory(winner: DualCamp | 'draw', reason: DualGameResultReason) {
      if (this.decisiveVictory) return
      this.decisiveVictory = { eventId: this.events.at(-1)!.id, winner, reason }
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
      if (this.sheriffElectionPending) {
        this.step = 'sheriff-election'
        // A self-explosion may have left a single candidate, who is now elected.
        if (this.sheriffElection.stage === 'speeches') this.settleSheriffWithoutVote(false)
        return true
      }
      return this.settleCollectedNights()
    },
    /** Settles the night, together with any earlier ones an interrupted election left open. */
    settleCollectedNights() {
      if (this.settlementWindow && this.suspendedNights.length) {
        this.settlementWindow = mergeSuspendedNights(
          this.suspendedNights,
          { round: this.round, window: this.settlementWindow },
          this.deadIdentityKeys,
        )
        this.suspendedNights = []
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
    commitSettlementDeaths(identityKeys?: string[], scheduleBomb = true) {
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
        deaths.push({
          seat: parsed.seat,
          slot: parsed.slot,
          roleId,
          source,
          ...(pending.night === undefined ? {} : { night: pending.night }),
        })
        if (
          scheduleBomb &&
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
      // A sheriff who self-exploded had to hand over the badge first; now night falls.
      if (this.settlementWindow.id.startsWith('settlement-self-explode-')) this.startNextNight()
      return true
    },
    closeSettlementWindow() {
      if (this.settlementWindow?.status !== 'awaiting-close') return false
      if (this.currentDeathShotIdentityKey || this.prepareNextDeathShot()) return false
      this.saveCheckpoint()
      return this.finishSettlementClose()
    },
    /** Death skills are done: hand over a dead sheriff's badge, then close the window. */
    finishSettlementClose(): boolean {
      if (this.settlementWindow?.status !== 'awaiting-close') return false
      const isDawnWindow =
        this.settlementWindow.id.startsWith('settlement-dawn-shot-') ||
        this.settlementWindow.id.startsWith('settlement-bomb-')
      const sheriffMustTransfer =
        sheriffCardIsDead(this) ||
        this.settlementWindow.pendingDeaths.some(
          (death) => death.identityKey === this.sheriffIdentityKey,
        )
      this.deferredDeathSkillIdentityKeys = this.deferredDeathSkillIdentityKeys.filter(
        (identityKey) => !this.processedDeathSkillIdentityKeys.includes(identityKey),
      )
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
      if (finalized && isDawnWindow) this.continueAfterDawn()
      return finalized
    },
    /**
     * The moderator ends the match with the chosen outcome, at any step. Effects that have not
     * been settled are dropped, and the ending itself is the only event recorded.
     */
    endGame(winner: DualWinner) {
      if (!this.configConfirmed || this.result) return false
      this.saveCheckpoint()
      if (this.settlementWindow && this.settlementWindow.status !== 'closed') {
        this.settlementWindow =
          currentVictoryCandidate(this.settlementWindow)?.winner === winner
            ? acceptSettlementCandidate(this.settlementWindow)
            : terminateSettlementWindow(this.settlementWindow)
        this.commitSettlementDeaths(undefined, false)
      }
      this.currentDeathShotIdentityKey = null
      this.completeGame(
        winner,
        this.decisiveVictory?.winner === winner
          ? { ...this.decisiveVictory.reason }
          : { code: 'moderator-decision' },
      )
      return true
    },
    /** Keeps the sign-up while it is being entered, so a reload does not lose it. */
    setSheriffSignupDraft(seats: number[]) {
      this.sheriffElection.enrolledSeats = [...seats].sort((first, second) => first - second)
    },
    /** Records who runs for sheriff; an empty list means nobody does. */
    confirmSheriffSignup(seats: number[]) {
      if (this.step !== 'sheriff-election' || this.sheriffElection.stage !== 'signup') return false
      if (new Set(seats).size !== seats.length) return false
      if (seats.some((seat) => seat === 1 || !activeIdentity(this, seat))) return false
      this.setSheriffSignupDraft(seats)
      this.saveCheckpoint()
      this.addEvent('sheriff-candidates-recorded', 'night', {
        identityIds: voteCandidatesFor(this, this.sheriffElection.enrolledSeats).map(
          ({ identityId }) => identityId,
        ),
      })
      if (!this.settleSheriffWithoutVote(!this.config.variants.sheriffSpeechesWhenAllRun)) {
        this.sheriffElection.stage = 'speeches'
      }
      return true
    },
    /** Withdrawing is possible until the first vote starts; nobody can leave the PK stage. */
    withdrawSheriffCandidates(seats: number[]) {
      const { stage, pkSeats } = this.sheriffElection
      if (this.step !== 'sheriff-election' || stage !== 'speeches' || pkSeats.length) return false
      if (!seats.length || new Set(seats).size !== seats.length) return false
      if (seats.some((seat) => !this.sheriffCandidateSeats.includes(seat))) return false
      this.saveCheckpoint()
      this.addEvent('sheriff-candidates-withdrawn', 'night', {
        identityIds: voteCandidatesFor(this, seats).map(({ identityId }) => identityId),
      })
      this.sheriffElection.withdrawnSeats.push(...seats)
      this.settleSheriffWithoutVote(false)
      return true
    },
    confirmSheriffSpeeches() {
      if (this.step !== 'sheriff-election' || this.sheriffElection.stage !== 'speeches') {
        return false
      }
      this.saveCheckpoint()
      if (!this.settleSheriffWithoutVote(true)) this.sheriffElection.stage = 'vote'
      return true
    },
    /** Ends the election when at most one candidate is left, or when nobody could vote. */
    settleSheriffWithoutVote(speechesOver: boolean) {
      const outcome = outcomeWithoutVote(
        voteCandidatesFor(this, this.sheriffCandidateSeats),
        this.sheriffVoterSeats,
        this.playerSeats.every(
          (seat) =>
            this.sheriffElection.enrolledSeats.includes(seat) || !activeIdentity(this, seat),
        ),
      )
      if (!outcome) return false
      const needsVoters = outcome.reason === 'nobody-can-vote' || outcome.reason === 'no-voters-left'
      if (needsVoters && !speechesOver) return false
      this.sheriffElection.stage = 'result'
      this.sheriffElection.outcome = outcome
      return true
    },
    setSheriffBallotDraft(ballots: DualBallot[]) {
      this.sheriffElection.ballots = ballots.map((ballot) => ({ ...ballot }))
    },
    submitSheriffVote(ballots: DualBallot[]) {
      if (this.step !== 'sheriff-election' || this.sheriffElection.stage !== 'vote') return false
      if (!isCompleteVote(ballots, this.sheriffVoterSeats, this.sheriffCandidateSeats)) return false
      this.setSheriffBallotDraft(
        [...ballots].sort((first, second) => first.voterSeat - second.voterSeat),
      )
      this.saveCheckpoint()
      const count = this.countSheriffBallots(this.sheriffElection.ballots)
      this.addEvent('sheriff-vote-recorded', 'night', cloneJson(count))
      this.sheriffElection.voteCount = count
      this.sheriffElection.outcome = outcomeOfVote(count)
      this.sheriffElection.stage = 'result'
      return true
    },
    /** The result has been announced: start the PK round, or finish and settle the night. */
    confirmSheriffResult() {
      const { stage, outcome } = this.sheriffElection
      if (this.step !== 'sheriff-election' || stage !== 'result' || !outcome) return false
      this.saveCheckpoint()
      if (outcome.decision === 'pk') {
        this.sheriffElection = {
          ...createSheriffElection(),
          stage: 'speeches',
          enrolledSeats: this.sheriffElection.enrolledSeats,
          withdrawnSeats: this.sheriffElection.withdrawnSeats,
          explodedSeats: this.sheriffElection.explodedSeats,
          pkSeats: [...outcome.seats],
        }
        return true
      }
      const elected = outcome.decision === 'elected' ? outcome : null
      this.sheriffSeat = elected?.seat ?? null
      this.sheriffIdentityKey = elected?.identityId ?? null
      this.sheriffElectionCompleted = true
      this.addEvent('sheriff-decided', 'night', {
        decision: outcome.decision,
        reason: outcome.reason,
        targetIdentityId: this.sheriffIdentityKey,
      })
      this.step = 'night-resolve'
      return this.settleCollectedNights()
    },
    /**
     * A wolf reveals itself during speeches: its current card dies and night falls at once. Its
     * lower card is active from that night on.
     */
    selfExplode(seat: number, knifeHintSeat: number | null) {
      const identity = activeIdentity(this, seat)
      if (!identity || !this.selfExplodeSeats.includes(seat)) return false
      if (knifeHintSeat !== null && !this.knifeHintSeatsFor(seat).includes(knifeHintSeat)) {
        return false
      }
      const duringElection = this.step === 'sheriff-election'
      const phase = duringElection ? 'night' : 'day'
      const identityKey = dualIdentityKey(seat, identity.slot)
      this.saveCheckpoint()
      this.addEvent('self-exploded', phase, {
        actorIdentityId: identityKey,
        during: duringElection ? 'sheriff-election' : 'day-speech',
        knifeHintSeat,
      })
      this.knifeHint =
        knifeHintSeat === null ? null : { seat: knifeHintSeat, round: this.round + 1 }
      const goodHadWon = victoryConditions(this, this.deadIdentityKeys).good
      this.deadIdentityKeys.push(identityKey)
      if (!goodHadWon && victoryConditions(this, this.deadIdentityKeys).good) {
        const reason: DualGameResultReason = {
          code: 'all-wolves-dead',
          effectType: 'self-explode',
        }
        this.addEvent('victory-candidate', 'result', {
          winner: 'good',
          reason,
          targetIdentityIds: [identityKey],
          decidingEffectId: `self-explode:${identityKey}`,
          settlementWindowId: 'self-explode',
        })
        this.markDecisiveVictory('good', reason)
      }
      this.postponeOldRogueDeaths(phase)
      if (duringElection) this.interruptSheriffElection(seat)
      else this.carriedSilencedSeats = []
      if (sheriffCardIsDead(this)) {
        return this.openFollowUpWindow('self-explode', 'night-intro')
      }
      this.startNextNight()
      return true
    },
    /** Old rogues due after today's speeches live on until the next day's speeches are over. */
    postponeOldRogueDeaths(phase: DualGameEventPhase) {
      for (const death of this.dueOldRogueDeaths) {
        death.diesAfterSpeechOnRound = this.round + 1
        this.addEvent('old-rogue-postponed', phase, {
          actorIdentityId: death.identityKey,
          cause: death.cause,
          diesAfterSpeechOnRound: death.diesAfterSpeechOnRound,
        })
      }
    },
    /** Leaves the night unsettled; the election goes on tomorrow, or a second wolf ends it. */
    interruptSheriffElection(explodedSeat: number) {
      this.sheriffElection.explodedSeats.push(explodedSeat)
      if (this.settlementWindow) {
        this.suspendedNights.push({ round: this.round, window: this.settlementWindow })
        this.settlementWindow = null
      }
      this.carriedSilencedSeats = this.config.variants.silenceCarriesOver
        ? this.silencedSeatsForToday
        : []
      if (this.carriedSilencedSeats.length) {
        this.addEvent('silence-carried-over', 'night', {
          seats: [...this.carriedSilencedSeats],
          appliesOnRound: this.round + 1,
        })
      }
      if (this.sheriffElection.explodedSeats.length < explosionsThatSwallowBadge) return
      this.sheriffElectionCompleted = true
      this.addEvent('sheriff-decided', 'night', {
        decision: 'lost',
        reason: 'badge-swallowed',
        targetIdentityId: null,
      })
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
      this.sheriffTransferFromIdentityKey = null
      // Super Admin may have added another death skill while the badge was being handed over.
      if (this.settlementWindow?.phase === 'day' && this.prepareNextDeathShot()) return true
      return this.finishSettlementClose()
    },
    confirmDawn() {
      if (this.step !== 'dawn') return false
      this.saveCheckpoint()
      // The gravedigger only learns about the previous day, so each new day starts clean.
      this.lastExiledIdentityKey = null
      const reports = this.nightDeathReports
      for (const { night, deaths, lastWords } of reports) {
        this.addEvent('dawn-announced', 'day', {
          deadIdentityIds: deaths.map((death) => dualIdentityKey(death.seat, death.slot)),
          ...(reports.length > 1 ? { night, lastWords } : {}),
        })
      }
      return this.continueAfterDawn()
    },
    /** Runs waiting death skills and a pending badge transfer in a day window of their own. */
    openFollowUpWindow(kind: 'dawn-shot' | 'admin' | 'self-explode', returnStep: DualGameStep): boolean {
      this.settlementCounter += 1
      this.settlementWindow = {
        ...createSettlementWindow(
          `settlement-${kind}-${this.round}-${this.settlementCounter}`,
          'day',
        ),
        status: 'awaiting-close',
      }
      this.settlementReturnStep = returnStep
      this.step = 'dawn-shots'
      return this.prepareNextDeathShot() || this.finishSettlementClose()
    },
    /** Runs the next dawn settlement in the configured order, or moves on to the speeches. */
    continueAfterDawn(): boolean {
      const startShots = () =>
        (this.deferredDeathSkillIdentityKeys.length > 0 || sheriffCardIsDead(this)) &&
        this.openFollowUpWindow('dawn-shot', 'dawn-shots')
      const startBomb = () => this.startPendingBomb()
      const started = this.config.variants.bombBeforeDawnShots
        ? startBomb() || startShots()
        : startShots() || startBomb()
      if (started) return true
      this.step = 'day-speech'
      return true
    },
    /** The speeches are over: from here until night nobody can self-explode. */
    confirmDaySpeeches() {
      if (this.step !== 'day-speech') return false
      this.saveCheckpoint()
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
      this.settlementReturnStep = 'bomb-resolve'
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
    /** Keeps ballots while they are being entered, so a reload does not lose them. */
    setBallotDraft(ballots: DualBallot[]) {
      this.dayVoteBallots = ballots.map((ballot) => ({ ...ballot }))
    },
    /** Records one vote for every eligible seat; an abstention is a ballot without a target. */
    submitDayVote(ballots: DualBallot[]) {
      if (this.step !== 'day-vote') return false
      if (!isCompleteVote(ballots, this.dayVoteVoterSeats, this.dayVoteCandidateSeats)) return false
      this.dayVoteBallots = ballots
        .map((ballot) => ({ ...ballot }))
        .sort((first, second) => first.voterSeat - second.voterSeat)
      this.saveCheckpoint()
      this.dayVoteRecord = this.tallyBallots(this.dayVoteBallots)
      this.addEvent('day-vote-recorded', 'day', cloneJson(this.dayVoteRecord))
      this.step = 'vote-result'
      return true
    },
    confirmVoteResult() {
      if (this.step !== 'vote-result' || !this.dayVoteRecord) return false
      this.saveCheckpoint()
      if (this.sequencePrinceCanAct) {
        this.sequencePrinceOfferedRound = this.round
        this.step = 'sequence-prince-decision'
        return true
      }
      return this.applyDayVote()
    },
    applyDayVote() {
      const record = this.dayVoteRecord
      if (!record) return false
      if (record.outcome === 'tie') return this.recordExileTie(record.leadingSeats)
      const leader = record.totals[0]
      // Super Admin may have removed the card after the vote was counted.
      if (leader && targetIdentityKey(this, leader.targetSeat) === leader.targetIdentityId) {
        return this.startExile(leader)
      }
      this.settlementWindow = null
      this.settlementReturnStep = null
      this.step = 'day-result'
      return true
    },
    startExile({ targetSeat, targetIdentityId, votes, voterSeats }: DualVoteTotal) {
      this.selections.exileTarget = targetSeat
      this.selections.exileTargetIdentityKey = targetIdentityId
      this.selections.exileVoterSeats = [...voterSeats]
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
        targetIdentityKeys: [targetIdentityId],
        resourceConsumptions: [],
      })
      this.addEvent('exile-targeted', 'day', {
        targetIdentityId,
        votes,
        effectId: exileEffectId,
        settlementWindowId: this.settlementWindow.id,
      })
      this.settlementReturnStep = 'day-result'
      return this.continueExileBeforeSettlement()
    },
    recordExileTie(tiedSeats: number[]) {
      const attempt = (this.dayVoteTieCount + 1) as 1 | 2
      this.dayVoteTieCount = attempt
      this.addEvent('exile-tied', 'day', {
        tiedIdentityIds: tiedSeats.flatMap((seat) => targetIdentityKey(this, seat) ?? []),
        attempt,
        decision: attempt === 1 ? 'revote' : 'no-exile',
      })
      if (attempt === 1) {
        this.dayVoteTieCandidateSeats = [...tiedSeats]
        this.dayVoteBallots = []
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
      const record = this.dayVoteRecord
      if (this.step !== 'sequence-prince-decision' || !record || this.sequencePrinceUsed) {
        return false
      }
      this.saveCheckpoint()
      this.addEvent('sequence-prince-decided', 'day', {
        actorIdentityIds: activeIdentityKeysForRole(this, 'sequence_prince'),
        decision: use ? 'revote' : 'keep-result',
        originalTargetIdentityIds: record.totals
          .filter((total) => record.leadingSeats.includes(total.targetSeat))
          .map((total) => total.targetIdentityId),
      })
      if (!use) return this.applyDayVote()
      this.sequencePrinceUsed = true
      this.dayVoteBallots = []
      this.dayVoteRecord = null
      this.step = 'day-vote'
      return true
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
      this.carriedSilencedSeats = []
      this.startNextNight()
    },
    startNextNight() {
      this.round += 1
      this.step = 'night-intro'
      this.selections = freshSelections()
      this.nightDeaths = []
      this.dayDeaths = []
      this.dayVoteTieCount = 0
      this.dayVoteTieCandidateSeats = []
      this.dayVoteBallots = []
      this.dayVoteRecord = null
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
      allowDeathSkill = false,
    ) {
      if (seat !== 1 && !this.assignments[seat]) return false
      this.saveCheckpoint()
      const previous = seat === 1 ? this.moderatorRole : this.assignments[seat]![slot]
      if (seat === 1) this.moderatorRole = roleId
      else this.assignments[seat]![slot] = roleId
      const identitySlot: DualIdentitySlot = seat === 1 ? 'god' : slot
      const key = dualIdentityKey(seat, identitySlot)
      const deathSkillAllowed =
        !alive && !this.deadIdentityKeys.includes(key) && cardHasDeathSkill(roleId)
          ? allowDeathSkill
          : null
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
        deathSkillAllowed,
      })
      // Correcting a card that was already dead must not drop a skill it is still waiting to use.
      const keepsWaiting = !alive && deathSkillAllowed === null && cardHasDeathSkill(roleId)
      if (!keepsWaiting) {
        this.deferredDeathSkillIdentityKeys = [
          ...this.deferredDeathSkillIdentityKeys.filter((item) => item !== key),
          ...(deathSkillAllowed ? [key] : []),
        ]
        this.processedDeathSkillIdentityKeys = this.processedDeathSkillIdentityKeys.filter(
          (item) => item !== key,
        )
      }
      this.reviewVictoryAfterAdminUpdate(key)
      this.startAdminFollowUps()
      return true
    },
    /**
     * At night or before the dawn announcement, the normal night close and dawn steps pick up the
     * badge and death skills. During an open day settlement, closing that window does. Otherwise
     * they are handled right away and the match returns to the step it was on.
     */
    startAdminFollowUps() {
      if (this.result || this.isNight || this.step === 'dawn') return
      if (this.settlementWindow && this.settlementWindow.status !== 'closed') return
      if (!this.deferredDeathSkillIdentityKeys.length && !sheriffCardIsDead(this)) return
      this.openFollowUpWindow('admin', this.step)
    },
    /** An admin change can create a victory candidate or undo one; it never ends the match. */
    reviewVictoryAfterAdminUpdate(identityKey: string) {
      if (!this.identityConfirmed) return
      const { good, wolf } = victoryConditions(this, deadOrDyingKeys(this))
      const decisive = this.decisiveVictory
      if (decisive) {
        const stillHolds =
          decisive.winner === 'draw' ? good && wolf : decisive.winner === 'good' ? good : wolf
        if (stillHolds) return
        this.decisiveVictory = null
      }
      if (!good && !wolf) return
      const winner: DualCamp = good ? 'good' : 'wolf'
      const reason: DualGameResultReason = {
        code: winner === 'good' ? 'admin-all-wolves-dead' : 'admin-no-gold-baby-alive',
      }
      this.addEvent('victory-candidate', 'result', {
        winner,
        reason,
        targetIdentityIds: [identityKey],
        decidingEffectId: `admin:${identityKey}`,
        settlementWindowId: 'admin',
      })
      this.markDecisiveVictory(winner, reason)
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
