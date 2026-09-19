import { defineStore } from 'pinia'
import type {
  DemoEvent,
  DemoResult,
  DemoSelections,
  DemoStep,
  GameConfig,
  GameMode,
  RoleId,
} from '@/domain/game'
import { seatNumbers } from '@/domain/game'
import {
  defaultDemoRules,
  defaultRoleCounts,
  demoBoard,
  identityOrder,
  roleById,
} from '@/mocks/demoBoard'
import { demoSteps, getDemoStep, stepIndex } from '@/mocks/demoScript'

interface GameState {
  mode: GameMode
  created: boolean
  configConfirmed: boolean
  config: GameConfig
  assignments: Partial<Record<number, RoleId>>
  identityConfirmed: boolean
  demoStep: DemoStep
  round: number
  selections: DemoSelections
  deadSeats: number[]
  events: DemoEvent[]
  result: DemoResult | null
  eventCounter: number
}

const freshSelections = (): DemoSelections => ({
  wolfTarget: null,
  seerTarget: null,
  seerResultRevealed: false,
  witchSave: null,
  witchPoison: null,
  witchPoisonTarget: null,
  exileTarget: null,
})

const initialState = (): GameState => ({
  mode: 'dual',
  created: false,
  configConfirmed: false,
  config: {
    boardId: demoBoard.id,
    playerCount: demoBoard.playerCount,
    roleCounts: { ...defaultRoleCounts },
    rules: { ...defaultDemoRules },
  },
  assignments: {},
  identityConfirmed: false,
  demoStep: 'night-intro',
  round: 1,
  selections: freshSelections(),
  deadSeats: [],
  events: [],
  result: null,
  eventCounter: 0,
})

export const useGameStore = defineStore('game', {
  state: initialState,

  getters: {
    assignedSeatsByRole:
      (state) =>
      (roleId: RoleId): number[] =>
        seatNumbers(state.config.playerCount).filter((seat) => state.assignments[seat] === roleId),
    assignedSeats: (state): number[] =>
      seatNumbers(state.config.playerCount).filter((seat) => Boolean(state.assignments[seat])),
    currentStepContent: (state) => getDemoStep(state.demoStep),
    currentStepNumber: (state) => stepIndex(state.demoStep) + 1,
    totalGameSteps: () => demoSteps.length,
    isNight: (state) => getDemoStep(state.demoStep).phase === 'night',
    livingSeats: (state): number[] =>
      seatNumbers(state.config.playerCount).filter((seat) => !state.deadSeats.includes(seat)),
    witchSeat: (state): number | null =>
      Number(
        Object.keys(state.assignments).find((seat) => state.assignments[Number(seat)] === 'witch'),
      ) || null,
    seerResult: (state): '狼人阵营' | '好人阵营' | null => {
      if (!state.selections.seerTarget) return null
      const targetRole = state.assignments[state.selections.seerTarget]
      return targetRole && roleById[targetRole].camp === 'wolf' ? '狼人阵营' : '好人阵营'
    },
    identityComplete: (state): boolean =>
      demoBoard.roles.every(
        (role) =>
          seatNumbers(state.config.playerCount).filter(
            (seat) => state.assignments[seat] === role.id,
          ).length === state.config.roleCounts[role.id],
      ),
  },

  actions: {
    setGameMode(mode: GameMode) {
      this.mode = mode
    },
    createGame() {
      const mode = this.mode
      this.$reset()
      this.mode = mode
      this.created = true
    },
    updateRules(rules: GameConfig['rules']) {
      this.config.rules = { ...rules }
    },
    updateSetup(
      playerCount: number,
      roleCounts: GameConfig['roleCounts'],
      rules: GameConfig['rules'],
    ) {
      this.config.playerCount = playerCount
      this.config.roleCounts = { ...roleCounts }
      this.config.rules = { ...rules }
    },
    confirmConfig() {
      this.created = true
      this.configConfirmed = true
      this.demoStep = 'night-intro'
    },
    registerNightRole(roleId: Exclude<RoleId, 'villager'>, seats: number[]) {
      const role = roleById[roleId]
      if (seats.length !== this.config.roleCounts[roleId]) return false

      const conflictingSeat = seats.some(
        (seat) => this.assignments[seat] && this.assignments[seat] !== roleId,
      )
      if (conflictingSeat) return false

      for (const seat of seatNumbers(this.config.playerCount)) {
        if (this.assignments[seat] === roleId) delete this.assignments[seat]
      }
      for (const seat of seats) this.assignments[seat] = roleId

      this.addEvent('身份同步', `${role.name}登记为 ${seats.join('、')} 号`, 'night', {
        kind: 'identity-sync',
        targetSeats: [...seats],
      })
      const specialRolesComplete = identityOrder.every(
        (item) =>
          this.assignedSeatsByRole(item.roleId).length === this.config.roleCounts[item.roleId],
      )
      if (specialRolesComplete) {
        for (const seat of seatNumbers(this.config.playerCount)) {
          if (!this.assignments[seat]) this.assignments[seat] = 'villager'
        }
        this.identityConfirmed = this.identityComplete
      }
      return true
    },
    addEvent(
      label: string,
      detail: string,
      tone: DemoEvent['tone'],
      context: Pick<DemoEvent, 'kind' | 'actorSeats' | 'targetSeats' | 'outcome'> = {},
    ) {
      this.eventCounter += 1
      this.events.push({ id: `event-${this.eventCounter}`, label, detail, tone, ...context })
    },
    setDemoStep(step: DemoStep) {
      this.demoStep = step
    },
    nextNightStep(afterRole: 'wolf' | 'seer' | 'witch'): DemoStep {
      const roleSteps: Array<{
        roleId: 'seer' | 'witch' | 'hunter'
        step: DemoStep
      }> = [
        { roleId: 'seer', step: 'seer' },
        { roleId: 'witch', step: 'witch-info' },
        { roleId: 'hunter', step: 'hunter-check' },
      ]
      const startIndex = afterRole === 'wolf' ? 0 : afterRole === 'seer' ? 1 : 2
      const next = roleSteps
        .slice(startIndex)
        .find((item) => this.config.roleCounts[item.roleId] > 0)
      return next?.step ?? 'night-resolve'
    },
    confirmNightIntro() {
      this.setDemoStep('wolves')
    },
    confirmWolfTarget(seat: number | null) {
      if (!seat || this.deadSeats.includes(seat)) return false
      this.selections.wolfTarget = seat
      this.addEvent('狼人行动', `狼人选择了 ${seat} 号作为演示目标`, 'night', {
        kind: 'wolf-target',
        actorSeats: this.assignedSeatsByRole('wolf'),
        targetSeats: [seat],
      })
      this.setDemoStep(this.nextNightStep('wolf'))
      return true
    },
    confirmSeerTarget(seat: number | null) {
      if (!seat || this.deadSeats.includes(seat)) return false
      this.selections.seerTarget = seat
      this.selections.seerResultRevealed = false
      const targetRole = this.assignments[seat]
      this.addEvent('预言家查验', `预言家查验了 ${seat} 号`, 'night', {
        kind: 'seer-check',
        actorSeats: this.assignedSeatsByRole('seer'),
        targetSeats: [seat],
        outcome: targetRole && roleById[targetRole].camp === 'wolf' ? '狼人' : '好人',
      })
      this.setDemoStep('seer-result')
      return true
    },
    confirmSeerResultSeen() {
      this.selections.seerResultRevealed = false
      this.setDemoStep(this.nextNightStep('seer'))
    },
    confirmWitchInfo() {
      this.setDemoStep('witch-antidote')
    },
    confirmWitchSave(use: boolean) {
      this.selections.witchSave = use
      this.addEvent('女巫解药', use ? '女巫在演示中使用了解药' : '女巫没有使用解药', 'night', {
        kind: 'witch-save',
        actorSeats: this.assignedSeatsByRole('witch'),
        targetSeats: this.selections.wolfTarget ? [this.selections.wolfTarget] : [],
        outcome: use ? '使用' : '未使用',
      })
      this.setDemoStep('witch-poison')
    },
    confirmWitchPoison(use: boolean, seat: number | null) {
      if (use && (!seat || this.deadSeats.includes(seat))) return false
      this.selections.witchPoison = use
      this.selections.witchPoisonTarget = use ? seat : null
      this.addEvent(
        '女巫毒药',
        use && seat ? `女巫在演示中选择了 ${seat} 号` : '女巫没有使用毒药',
        'night',
        {
          kind: 'witch-poison',
          actorSeats: this.assignedSeatsByRole('witch'),
          targetSeats: use && seat ? [seat] : [],
          outcome: use ? '使用' : '未使用',
        },
      )
      this.setDemoStep(this.nextNightStep('witch'))
      return true
    },
    confirmHunterCheck() {
      if (!this.identityConfirmed) return false
      this.setDemoStep('night-resolve')
      return true
    },
    resolveDemoNight() {
      const nextDead = new Set(this.deadSeats)
      if (!this.selections.witchSave && this.selections.wolfTarget) {
        nextDead.add(this.selections.wolfTarget)
      }
      if (this.selections.witchPoison && this.selections.witchPoisonTarget) {
        nextDead.add(this.selections.witchPoisonTarget)
      }
      this.deadSeats = [...nextDead].sort((a, b) => a - b)
      const detail = this.deadSeats.length
        ? `模拟结算：${this.deadSeats.join('、')} 号离场`
        : '模拟结算：平安夜'
      this.addEvent('第一夜结算', detail, 'result', {
        kind: 'night-resolve',
        targetSeats: [...this.deadSeats],
        outcome: this.deadSeats.length ? '离场' : '平安夜',
      })
      this.setDemoStep('dawn')
    },
    confirmDawn() {
      this.setDemoStep('day-exile')
    },
    confirmExile(seat: number | null) {
      if (!seat || this.deadSeats.includes(seat)) return false
      this.selections.exileTarget = seat
      this.deadSeats = [...new Set([...this.deadSeats, seat])].sort((a, b) => a - b)
      this.addEvent('白天放逐', `${seat} 号被记录为最终放逐玩家`, 'day', {
        kind: 'exile',
        targetSeats: [seat],
      })
      this.setDemoStep('day-result')
      return true
    },
    previewNextNight() {
      this.round = 2
      this.addEvent('进入第二夜', '演示流程已验证昼夜衔接', 'night', { kind: 'system' })
      this.setDemoStep('next-night')
    },
    finishDemo() {
      this.addEvent('演示结束', 'Phase 1 完整主持路径已走通', 'result', { kind: 'system' })
      this.result = {
        winner: 'good',
        reason: '演示脚本完成：好人阵营获得模拟胜利',
        rounds: this.round,
        events: [...this.events],
      }
    },
    previousGameStep() {
      const previous: Partial<Record<DemoStep, DemoStep>> = {
        wolves: 'night-intro',
        seer: 'wolves',
        'seer-result': 'seer',
        'witch-info': this.config.roleCounts.seer ? 'seer-result' : 'wolves',
        'witch-antidote': 'witch-info',
        'witch-poison': 'witch-antidote',
        'hunter-check': this.config.roleCounts.witch
          ? 'witch-poison'
          : this.config.roleCounts.seer
            ? 'seer-result'
            : 'wolves',
        'night-resolve': this.config.roleCounts.hunter
          ? 'hunter-check'
          : this.config.roleCounts.witch
            ? 'witch-poison'
            : this.config.roleCounts.seer
              ? 'seer-result'
              : 'wolves',
        dawn: 'night-resolve',
        'day-exile': 'dawn',
        'day-result': 'day-exile',
        'next-night': 'day-result',
      }
      const destination = previous[this.demoStep]
      if (destination) this.demoStep = destination
    },
    replaySameConfig() {
      const mode = this.mode
      const config = {
        boardId: this.config.boardId,
        playerCount: this.config.playerCount,
        roleCounts: { ...this.config.roleCounts },
        rules: { ...this.config.rules },
      }
      this.$reset()
      this.mode = mode
      this.created = true
      this.configConfirmed = true
      this.config = config
    },
    returnHome() {
      this.$reset()
    },
  },
})
