import { defineStore } from 'pinia'
import type {
  ActiveIdentity,
  DualCamp,
  DualGameConfig,
  DualGameEvent,
  DualGameResult,
  DualGameStep,
  DualIdentityDeath,
  DualIdentitySlot,
  DualPlayerIdentitySlot,
  DualRoleId,
  DualSeatAssignment,
  DualSelections,
} from '@/domain/dualGame'
import { dualIdentityKey } from '@/domain/dualGame'
import {
  defaultDualAssignments,
  defaultDualConfig,
  defaultDualModeratorRole,
  dualRoleById,
  dualRoleOrder,
  dualWolfRoleIds,
} from '@/mocks/dualBoard'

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
  antidoteAvailable: boolean
  poisonAvailable: boolean
  events: DualGameEvent[]
  eventCounter: number
  result: DualGameResult | null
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

const cloneConfig = (config: DualGameConfig): DualGameConfig => ({
  ...config,
  roleCounts: { ...config.roleCounts },
  rules: { ...config.rules, rolePriority: [...config.rules.rolePriority] },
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
  seerTarget: null,
  witchSave: null,
  witchPoisonTarget: null,
  exileTarget: null,
})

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
  antidoteAvailable: true,
  poisonAvailable: true,
  events: [],
  eventCounter: 0,
  result: null,
  history: [],
})

const activeIdentity = (
  state: Pick<
    DualGameState,
    'assignments' | 'moderatorRole' | 'deadIdentityKeys' | 'identityConfirmed'
  >,
  seat: number,
): ActiveIdentity | null => {
  if (seat === 1) {
    if (!state.moderatorRole || state.deadIdentityKeys.includes(dualIdentityKey(1, 'god'))) {
      return null
    }
    return { slot: 'god', roleId: state.moderatorRole }
  }
  const assignment = state.assignments[seat]
  if (!assignment) return null
  if (!assignment.upper && !state.identityConfirmed) return null
  if (assignment.upper && !state.deadIdentityKeys.includes(dualIdentityKey(seat, 'upper'))) {
    return { slot: 'upper', roleId: assignment.upper }
  }
  if (assignment.lower && !state.deadIdentityKeys.includes(dualIdentityKey(seat, 'lower'))) {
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

const identitySlotLabel = (slot: DualIdentitySlot) => {
  if (slot === 'god') return '上帝牌'
  return slot === 'upper' ? '上牌' : '下牌'
}

const describeIdentityKey = (state: DualGameState, key: string) => {
  const identity = parseIdentityKey(key)
  if (!identity) return '未知身份'
  const roleId =
    identity.slot === 'god'
      ? state.moderatorRole
      : state.assignments[identity.seat]?.[identity.slot]
  return `${identity.seat}号${identitySlotLabel(identity.slot)}${roleId ? dualRoleById[roleId].name : '待登记身份'}`
}

const allSeatsFor = (state: DualGameState) => [1, ...Object.keys(state.assignments).map(Number)]

const activeSeatsForRole = (state: DualGameState, roleId: DualRoleId) =>
  allSeatsFor(state).filter((seat) => activeIdentity(state, seat)?.roleId === roleId)

const roleIsActive = (state: DualGameState, roleId: DualRoleId) =>
  activeSeatsForRole(state, roleId).length > 0

const activeWolfSeatsFor = (state: DualGameState) =>
  allSeatsFor(state).filter((seat) => {
    const identity = activeIdentity(state, seat)
    return identity ? dualRoleById[identity.roleId].category === 'wolf' : false
  })

const wolfRoleIsActive = (state: DualGameState) => activeWolfSeatsFor(state).length > 0

const describeActiveIdentity = (state: DualGameState, seat: number) => {
  const identity = activeIdentity(state, seat)
  if (!identity) return `${seat}号已出局玩家`
  return `${seat}号${identitySlotLabel(identity.slot)}${dualRoleById[identity.roleId].name}`
}

const derivedGoldBabySeats = (state: DualGameState) =>
  Object.entries(state.assignments)
    .filter(([, assignment]) => {
      if (!assignment.upper || !assignment.lower) return false
      return (
        dualRoleById[assignment.upper].category === 'civilian' &&
        dualRoleById[assignment.lower].category === 'civilian'
      )
    })
    .map(([seat]) => Number(seat))

const sameSeatSet = (first: number[], second: number[]) =>
  first.length === second.length && first.every((seat) => second.includes(seat))

const wolfIdentityKeys = (state: DualGameState) => [
  ...(state.moderatorRole && dualRoleById[state.moderatorRole].category === 'wolf'
    ? [dualIdentityKey(1, 'god')]
    : []),
  ...Object.entries(state.assignments).flatMap(([seatValue, assignment]) => {
    const seat = Number(seatValue)
    const keys: string[] = []
    if (assignment.upper && dualRoleById[assignment.upper].category === 'wolf') {
      keys.push(dualIdentityKey(seat, 'upper'))
    }
    if (assignment.lower && dualRoleById[assignment.lower].category === 'wolf') {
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

const identityValidationErrors = (state: DualGameState) => {
  const errors: string[] = []
  for (const roleId of dualRoleOrder) {
    const actual = assignmentCount(state, roleId)
    const expected = state.config.roleCounts[roleId]
    if (actual !== expected) {
      errors.push(`${dualRoleById[roleId].name}已登记 ${actual}/${expected} 张`)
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
  if (babies.length > state.config.rules.goldBabyLimit) {
    errors.push(`金宝宝共 ${babies.length} 人，超过上限 ${state.config.rules.goldBabyLimit} 人`)
  }
  if (state.config.rules.rolePriorityEnabled) {
    const rank = new Map(state.config.rules.rolePriority.map((roleId, index) => [roleId, index]))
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

const determineWinner = (state: DualGameState): DualCamp | null => {
  const wolves = wolfIdentityKeys(state)
  if (wolves.length > 0 && wolves.every((key) => state.deadIdentityKeys.includes(key))) {
    return 'good'
  }
  const babies = derivedGoldBabySeats(state)
  if (state.identityConfirmed && babies.length === 0) return 'wolf'
  if (
    babies.length > 0 &&
    babies.every(
      (seat) =>
        state.deadIdentityKeys.includes(dualIdentityKey(seat, 'upper')) &&
        state.deadIdentityKeys.includes(dualIdentityKey(seat, 'lower')),
    )
  ) {
    return 'wolf'
  }
  return null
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
    identityCountByRole:
      (state) =>
      (roleId: DualRoleId): number =>
        assignmentCount(state, roleId),
    identityKeysByRole:
      (state) =>
      (roleId: DualRoleId): string[] =>
        identityKeysForRole(state, roleId),
    identityErrors: (state): string[] => identityValidationErrors(state),
    goldBabySeats: (state): number[] =>
      state.identityConfirmed ? derivedGoldBabySeats(state) : [...state.goldBabyMarkers],
    wolfIdentityKeys: (state): string[] => wolfIdentityKeys(state),
    activeWolfSeats: (state): number[] => activeWolfSeatsFor(state),
    hasActiveWolf: (state): boolean => wolfRoleIsActive(state),
    canWolfPierce: (state): boolean =>
      state.config.rules.wolfPiercing &&
      Object.entries(state.assignments).some(
        ([seat, assignment]) =>
          Boolean(assignment.upper) &&
          Boolean(assignment.lower) &&
          dualRoleById[assignment.upper!].category === 'wolf' &&
          dualRoleById[assignment.lower!].category === 'wolf' &&
          dualRoleById[activeIdentity(state, Number(seat))?.roleId ?? 'villager'].category ===
            'wolf',
      ),
    seerResult: (state): { camp: DualCamp; roleId: DualRoleId | null } | null => {
      if (!state.selections.seerTarget) return null
      const identity = activeIdentity(state, state.selections.seerTarget)
      if (!identity && !state.identityConfirmed) return { camp: 'good', roleId: null }
      if (!identity) return null
      return { camp: dualRoleById[identity.roleId].camp, roleId: identity.roleId }
    },
    isNight: (state): boolean =>
      [
        'night-intro',
        'gold-babies',
        'wolves',
        'seer',
        'seer-result',
        'witch-info',
        'witch-save',
        'witch-poison',
        'hunter-check',
        'elder',
        'night-resolve',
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
      assignment[slot] = assignment[slot] === this.identityRole ? null : this.identityRole
    },
    toggleModeratorIdentity() {
      this.moderatorRole = this.moderatorRole === this.identityRole ? null : this.identityRole
    },
    registerRole(roleId: DualRoleId, keys: string[], includeModerator = false) {
      const normalizedKeys = [
        ...keys,
        ...(includeModerator && !keys.includes(dualIdentityKey(1, 'god'))
          ? [dualIdentityKey(1, 'god')]
          : []),
      ]
      const expected = this.config.roleCounts[roleId]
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

      const labels = parsed
        .filter((identity): identity is NonNullable<typeof identity> => Boolean(identity))
        .map(
          (identity) =>
            `${identity.seat}号${identitySlotLabel(identity.slot)}${dualRoleById[roleId].name}`,
        )
      this.addEvent('身份同步', `登记${labels.join('、')}。`, 'night', {
        kind: 'identity-sync',
        actorSeats: parsed.filter(Boolean).map((identity) => identity!.seat),
        actorIdentityKeys: normalizedKeys,
      })

      const specialRolesComplete = dualRoleOrder
        .filter((item) => item !== 'villager')
        .every((item) => assignmentCount(this, item) === this.config.roleCounts[item])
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
          this.config.roleCounts.villager
        ) {
          for (const identity of emptySlots) {
            this.assignments[identity.seat]![identity.slot] = 'villager'
          }
          if (moderatorNeedsVillager) this.moderatorRole = 'villager'
          const errors = identityValidationErrors(this)
          this.identityConfirmed = errors.length === 0
          if (this.identityConfirmed) {
            this.addEvent(
              '身份登记完成',
              `所有剩余牌位自动补为平民；金宝宝为 ${derivedGoldBabySeats(this).join('、')} 号。`,
              'setup',
            )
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
      this.events = []
      this.eventCounter = 0
      this.history = []
      this.step = 'gold-babies'
    },
    loadDemoAssignments() {
      if (this.config.seatCount !== defaultDualConfig.seatCount) return false
      const countsMatch = dualRoleOrder.every(
        (roleId) => this.config.roleCounts[roleId] === defaultDualConfig.roleCounts[roleId],
      )
      if (!countsMatch) return false
      this.assignments = cloneAssignments(defaultDualAssignments)
      this.moderatorRole = defaultDualModeratorRole
      this.goldBabyMarkers = derivedGoldBabySeats(this)
      return true
    },
    confirmIdentities() {
      if (identityValidationErrors(this).length > 0) return false
      this.identityConfirmed = true
      this.step = 'night-intro'
      this.addEvent(
        '身份登记完成',
        `已登记 ${this.config.participantCount} 个座位（1号为上帝）、${this.config.identityCount} 张身份牌；金宝宝为 ${derivedGoldBabySeats(this).join('、')} 号`,
        'setup',
      )
      return true
    },
    addEvent(
      label: string,
      detail: string,
      phase: DualGameEvent['phase'],
      context: Pick<
        DualGameEvent,
        | 'kind'
        | 'actorSeats'
        | 'targetSeats'
        | 'actorIdentityKeys'
        | 'targetIdentityKeys'
        | 'outcome'
      > = {},
    ) {
      this.eventCounter += 1
      this.events.push({
        id: `dual-event-${this.eventCounter}`,
        round: this.round,
        phase,
        label,
        detail,
        ...context,
      })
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
        antidoteAvailable: this.antidoteAvailable,
        poisonAvailable: this.poisonAvailable,
        events: this.events.map((event) => ({ ...event })),
        eventCounter: this.eventCounter,
        result: this.result
          ? { ...this.result, events: this.result.events.map((event) => ({ ...event })) }
          : null,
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
      this.antidoteAvailable = snapshot.antidoteAvailable
      this.poisonAvailable = snapshot.poisonAvailable
      this.events = snapshot.events.map((event) => ({ ...event }))
      this.eventCounter = snapshot.eventCounter
      this.result = snapshot.result
        ? { ...snapshot.result, events: snapshot.result.events.map((event) => ({ ...event })) }
        : null
      return true
    },
    nextNightStep(after: 'wolf' | 'seer' | 'witch' | 'hunter' | 'elder'): DualGameStep {
      const candidates: Array<{ roleId: DualRoleId; step: DualGameStep }> = [
        { roleId: 'seer', step: 'seer' },
        { roleId: 'witch', step: 'witch-info' },
        { roleId: 'hunter', step: 'hunter-check' },
        { roleId: 'elder', step: 'elder' },
      ]
      const startByRole = { wolf: 0, seer: 1, witch: 2, hunter: 3, elder: 4 }
      const next = candidates.slice(startByRole[after]).find((item) => {
        const needsRegistration =
          !this.identityConfirmed &&
          assignmentCount(this, item.roleId) !== this.config.roleCounts[item.roleId]
        return needsRegistration || roleIsActive(this, item.roleId)
      })
      return next?.step ?? 'night-resolve'
    },
    beginNight() {
      this.saveCheckpoint()
      this.nightDeaths = []
      this.dayDeaths = []
      this.selections = freshSelections()
      if (this.round === 1 && this.goldBabyMarkers.length === 0) {
        this.step = 'gold-babies'
        return
      }
      this.startWolfStep()
    },
    confirmGoldBabies(seats: number[]) {
      const uniqueSeats = [...new Set(seats)].sort((first, second) => first - second)
      if (
        uniqueSeats.length === 0 ||
        uniqueSeats.length > this.config.rules.goldBabyLimit ||
        uniqueSeats.some((seat) => !this.assignments[seat])
      ) {
        return false
      }
      this.saveCheckpoint()
      this.goldBabyMarkers = uniqueSeats
      this.addEvent('金宝宝确认', `首夜确认 ${uniqueSeats.join('、')} 号为金宝宝。`, 'setup', {
        kind: 'gold-baby-confirm',
        targetSeats: uniqueSeats,
        outcome: '金宝宝',
      })
      this.startWolfStep()
      return true
    },
    startWolfStep() {
      const needsWolfRegistration = dualWolfRoleIds.some(
        (roleId) => assignmentCount(this, roleId) !== this.config.roleCounts[roleId],
      )
      if (needsWolfRegistration || wolfRoleIsActive(this)) {
        this.step = 'wolves'
      } else {
        this.addEvent(
          '狼人空刀',
          '仍有狼人牌存活，但当前没有生效的狼人身份，本夜跳过狼刀。',
          'night',
        )
        this.step = this.nextNightStep('wolf')
      }
    },
    confirmWolfTarget(seat: number | null) {
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && !targetKey) return false
      if (!seat && wolfRoleIsActive(this)) return false
      this.saveCheckpoint()
      this.selections.wolfTarget = seat
      const actors = activeWolfSeatsFor(this)
        .map((actorSeat) => describeActiveIdentity(this, actorSeat))
        .join('、')
      this.addEvent(
        seat ? '狼人行动' : '狼人空刀',
        seat
          ? `${actors}选择击杀${describeIdentityKey(this, targetKey!)}。`
          : '当前没有生效的狼人身份，本夜空刀。',
        'night',
        {
          kind: 'wolf-target',
          actorSeats: activeWolfSeatsFor(this),
          targetSeats: seat ? [seat] : [],
          actorIdentityKeys: activeWolfIdentityKeysFor(this),
          targetIdentityKeys: targetKey ? [targetKey] : [],
        },
      )
      this.step = this.nextNightStep('wolf')
      return true
    },
    confirmSeerTarget(seat: number) {
      const targetKey = targetIdentityKey(this, seat)
      if (!targetKey) return false
      this.saveCheckpoint()
      this.selections.seerTarget = seat
      const result = activeIdentity(this, seat)
      const outcome = result && dualRoleById[result.roleId].camp === 'wolf' ? '狼人' : '好人'
      const actors = activeSeatsForRole(this, 'seer')
        .map((actorSeat) => describeActiveIdentity(this, actorSeat))
        .join('、')
      this.addEvent(
        '预言家查验',
        `${actors || '预言家'}查验了${describeIdentityKey(this, targetKey)}，结果为${outcome}。`,
        'night',
        {
          kind: 'seer-check',
          actorSeats: activeSeatsForRole(this, 'seer'),
          targetSeats: [seat],
          actorIdentityKeys: activeIdentityKeysForRole(this, 'seer'),
          targetIdentityKeys: [targetKey],
          outcome,
        },
      )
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
    confirmWitchSave(use: boolean) {
      const target = this.selections.wolfTarget
      if (use && (!target || !this.antidoteAvailable)) return false
      const witchSeats = activeSeatsForRole(this, 'witch')
      const selfSaveAllowed =
        this.round === 1
          ? this.config.rules.witchFirstNightSelfSave
          : this.config.rules.witchLaterSelfSave
      if (use && target && witchSeats.includes(target) && !selfSaveAllowed) return false
      this.saveCheckpoint()
      this.selections.witchSave = use
      if (use) this.antidoteAvailable = false
      const actors = witchSeats.map((seat) => describeActiveIdentity(this, seat)).join('、')
      this.addEvent(
        '女巫解药',
        use && target
          ? `${actors}对${describeIdentityKey(this, targetIdentityKey(this, target)!)}使用了解药。`
          : `${actors}没有使用解药。`,
        'night',
        {
          kind: 'witch-save',
          actorSeats: witchSeats,
          targetSeats: use && target ? [target] : [],
          actorIdentityKeys: activeIdentityKeysForRole(this, 'witch'),
          targetIdentityKeys:
            use && target && targetIdentityKey(this, target)
              ? [targetIdentityKey(this, target)!]
              : [],
          outcome: use ? '使用解药' : '未使用解药',
        },
      )
      this.step = 'witch-poison'
      return true
    },
    confirmWitchPoison(seat: number | null) {
      const targetKey = seat ? targetIdentityKey(this, seat) : null
      if (seat && (!targetKey || !this.poisonAvailable)) return false
      this.saveCheckpoint()
      this.selections.witchPoisonTarget = seat
      if (seat) this.poisonAvailable = false
      const witchSeats = activeSeatsForRole(this, 'witch')
      const actors = witchSeats
        .map((actorSeat) => describeActiveIdentity(this, actorSeat))
        .join('、')
      this.addEvent(
        '女巫毒药',
        seat
          ? `${actors}对${describeIdentityKey(this, targetKey!)}使用了毒药。`
          : `${actors}没有使用毒药。`,
        'night',
        {
          kind: 'witch-poison',
          actorSeats: witchSeats,
          targetSeats: seat ? [seat] : [],
          actorIdentityKeys: activeIdentityKeysForRole(this, 'witch'),
          targetIdentityKeys: targetKey ? [targetKey] : [],
          outcome: seat ? '使用毒药' : '未使用毒药',
        },
      )
      this.step = this.nextNightStep('witch')
      return true
    },
    confirmHunterCheck() {
      this.saveCheckpoint()
      const actors = activeSeatsForRole(this, 'hunter')
        .map((seat) => describeActiveIdentity(this, seat))
        .join('、')
      this.addEvent(
        '猎人状态',
        actors ? `${actors}已确认当前技能状态。` : '当前没有生效的猎人身份，本夜跳过。',
        'night',
        {
          actorSeats: activeSeatsForRole(this, 'hunter'),
          actorIdentityKeys: activeIdentityKeysForRole(this, 'hunter'),
        },
      )
      this.step = this.nextNightStep('hunter')
    },
    confirmElderAction() {
      this.saveCheckpoint()
      const actors = activeSeatsForRole(this, 'elder')
        .map((seat) => describeActiveIdentity(this, seat))
        .join('、')
      this.addEvent(
        '禁言长老',
        actors
          ? `${actors}身份已同步；技能目标规则未定，本夜暂不记录目标。`
          : '当前没有生效的禁言长老，本夜跳过。',
        'night',
        {
          actorSeats: activeSeatsForRole(this, 'elder'),
          actorIdentityKeys: activeIdentityKeysForRole(this, 'elder'),
        },
      )
      this.step = 'night-resolve'
    },
    skipInactiveRole(roleId: 'seer' | 'witch' | 'hunter' | 'elder') {
      if (roleIsActive(this, roleId)) return false
      this.saveCheckpoint()
      this.addEvent(
        `${dualRoleById[roleId].name}跳过`,
        `当前没有生效的${dualRoleById[roleId].name}身份，本夜不行动。`,
        'night',
      )
      this.step = this.nextNightStep(roleId)
      return true
    },
    damageSeat(
      seat: number,
      source: DualIdentityDeath['source'],
      pierce = false,
    ): DualIdentityDeath[] {
      const deaths: DualIdentityDeath[] = []
      const damageOnce = () => {
        const identity = activeIdentity(this, seat)
        if (!identity) return
        this.deadIdentityKeys.push(dualIdentityKey(seat, identity.slot))
        deaths.push({ seat, slot: identity.slot, roleId: identity.roleId, source })
      }
      damageOnce()
      if (pierce) damageOnce()
      return deaths
    },
    completeGame(winner: DualCamp, reason: string) {
      this.addEvent(winner === 'good' ? '好人胜利' : '狼人胜利', reason, 'result')
      this.result = {
        winner,
        reason,
        rounds: this.round,
        events: this.events.map((event) => ({ ...event })),
      }
      this.step = 'game-over'
    },
    resolveNight() {
      this.saveCheckpoint()
      const wolfTarget = this.selections.wolfTarget
      if (wolfTarget && !this.selections.witchSave) {
        const deaths = this.damageSeat(wolfTarget, 'wolf', this.canWolfPierce)
        this.nightDeaths.push(...deaths)
        if (deaths.length) {
          this.addEvent(
            '狼刀结算',
            `${deaths
              .map(
                (death) =>
                  `${death.seat}号${identitySlotLabel(death.slot)}${dualRoleById[death.roleId].name}`,
              )
              .join('、')}死亡。`,
            'night',
            {
              kind: 'night-resolve',
              targetSeats: [wolfTarget],
              targetIdentityKeys: deaths.map((death) => dualIdentityKey(death.seat, death.slot)),
              outcome: '死亡',
            },
          )
        }
        const winner = determineWinner(this)
        if (winner) {
          this.completeGame(
            winner,
            winner === 'wolf'
              ? '狼刀结算后，所有金宝宝的两张身份均已死亡。'
              : '狼刀结算后，包括1号上帝牌在内的所有狼人身份均已死亡。',
          )
          return
        }
      }
      const poisonTarget = this.selections.witchPoisonTarget
      if (poisonTarget) {
        const deaths = this.damageSeat(poisonTarget, 'poison')
        this.nightDeaths.push(...deaths)
        if (deaths.length) {
          this.addEvent(
            '毒药结算',
            `${poisonTarget}号${identitySlotLabel(deaths[0]!.slot)}${dualRoleById[deaths[0]!.roleId].name}死亡。`,
            'night',
            {
              kind: 'night-resolve',
              targetSeats: [poisonTarget],
              targetIdentityKeys: deaths.map((death) => dualIdentityKey(death.seat, death.slot)),
              outcome: '死亡',
            },
          )
        }
        const winner = determineWinner(this)
        if (winner) {
          this.completeGame(
            winner,
            winner === 'good'
              ? '毒药结算后，包括1号上帝牌在内的所有狼人身份均已死亡。'
              : '毒药结算后，所有金宝宝的两张身份均已死亡。',
          )
          return
        }
      }
      this.step = this.round === 1 ? 'sheriff-election' : 'dawn'
    },
    confirmSheriff(seat: number | null) {
      if (seat && !activeIdentity(this, seat)) return false
      this.saveCheckpoint()
      this.sheriffSeat = seat
      this.addEvent(
        '警长竞选',
        seat
          ? `${describeActiveIdentity(this, seat)}获得警徽；首夜死亡信息仍未公布。`
          : '警徽流失；本局没有警长。',
        'day',
        {
          kind: 'sheriff',
          targetSeats: seat ? [seat] : [],
          targetIdentityKeys:
            seat && targetIdentityKey(this, seat) ? [targetIdentityKey(this, seat)!] : [],
        },
      )
      this.step = 'dawn'
      return true
    },
    confirmDawn() {
      this.saveCheckpoint()
      this.addEvent(
        '天亮公布',
        this.nightDeaths.length
          ? `公布 ${[...new Set(this.nightDeaths.map((death) => death.seat))].join('、')} 号本夜失去一张身份牌。`
          : '本夜没有身份牌死亡。',
        'day',
      )
      this.step = 'day-vote'
    },
    confirmExile(seat: number) {
      if (!activeIdentity(this, seat)) return false
      this.saveCheckpoint()
      this.selections.exileTarget = seat
      const deaths = this.damageSeat(seat, 'exile')
      this.dayDeaths = deaths
      const death = deaths[0]
      if (!death) return false
      this.addEvent(
        '放逐投票',
        `${seat}号${identitySlotLabel(death.slot)}${dualRoleById[death.roleId].name}被放逐；现场不公开身份。`,
        'day',
        {
          kind: 'exile',
          targetSeats: [seat],
          targetIdentityKeys: [dualIdentityKey(death.seat, death.slot)],
          outcome: '被放逐',
        },
      )
      const winner = determineWinner(this)
      if (winner) {
        this.completeGame(
          winner,
          winner === 'good'
            ? '放逐结算后，包括1号上帝牌在内的所有狼人身份均已死亡。'
            : '放逐结算后，所有金宝宝的两张身份均已死亡。',
        )
        return true
      }
      this.step = 'day-result'
      return true
    },
    beginNextRound() {
      this.saveCheckpoint()
      this.round += 1
      this.step = 'night-intro'
      this.selections = freshSelections()
      this.nightDeaths = []
      this.dayDeaths = []
    },
    finishMock() {
      this.saveCheckpoint()
      const reason = '主持人手动结束 Mock；当前尚未满足任一阵营的自动胜利条件。'
      this.addEvent('Mock 结束', reason, 'result')
      this.result = {
        winner: 'ongoing',
        reason,
        rounds: this.round,
        events: this.events.map((event) => ({ ...event })),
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
      this.deadIdentityKeys = alive
        ? this.deadIdentityKeys.filter((item) => item !== key)
        : [...new Set([...this.deadIdentityKeys, key])]
      this.addEvent(
        'Super Admin 修正',
        `${seat}号${identitySlotLabel(identitySlot)}由${previous ? dualRoleById[previous].name : '空'}改为${dualRoleById[roleId].name}，状态改为${alive ? '存活' : '死亡'}。`,
        'admin',
        {
          targetSeats: [seat],
          targetIdentityKeys: [key],
          outcome: alive ? '存活' : '死亡',
        },
      )
      if (this.identityConfirmed) {
        const winner = determineWinner(this)
        if (winner) {
          this.completeGame(
            winner,
            winner === 'good'
              ? 'Super Admin 修正后，所有狼人身份牌均已死亡。'
              : 'Super Admin 修正后，场上已没有存活金宝宝。',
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
