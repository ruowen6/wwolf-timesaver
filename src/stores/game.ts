import { defineStore } from 'pinia'
import type {
  DemoEvent,
  DemoResult,
  DemoSelections,
  DemoStep,
  GameConfig,
  RoleId,
} from '@/domain/game'
import { seatNumbers } from '@/domain/game'
import { defaultDemoRules, demoBoard, identityOrder, roleById } from '@/mocks/demoBoard'
import { demoSteps, getDemoStep, stepIndex } from '@/mocks/demoScript'

interface GameState {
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
  created: false,
  configConfirmed: false,
  config: {
    boardId: demoBoard.id,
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
        seatNumbers(demoBoard.playerCount).filter((seat) => state.assignments[seat] === roleId),
    assignedSeats: (state): number[] =>
      seatNumbers(demoBoard.playerCount).filter((seat) => Boolean(state.assignments[seat])),
    currentStepContent: (state) => getDemoStep(state.demoStep),
    currentStepNumber: (state) => stepIndex(state.demoStep) + 1,
    totalGameSteps: () => demoSteps.length,
    isNight: (state) => getDemoStep(state.demoStep).phase === 'night',
    livingSeats: (state): number[] =>
      seatNumbers(demoBoard.playerCount).filter((seat) => !state.deadSeats.includes(seat)),
    witchSeat: (state): number | null =>
      Number(
        Object.keys(state.assignments).find((seat) => state.assignments[Number(seat)] === 'witch'),
      ) || null,
    seerResult: (state): '狼人阵营' | '好人阵营' | null => {
      if (!state.selections.seerTarget) return null
      return state.assignments[state.selections.seerTarget] === 'wolf' ? '狼人阵营' : '好人阵营'
    },
    identityComplete: (state): boolean =>
      demoBoard.roles.every(
        (role) =>
          seatNumbers(demoBoard.playerCount).filter((seat) => state.assignments[seat] === role.id)
            .length === role.count,
      ),
  },

  actions: {
    createGame() {
      this.$reset()
      this.created = true
    },
    updateRules(rules: GameConfig['rules']) {
      this.config.rules = { ...rules }
    },
    confirmConfig() {
      this.created = true
      this.configConfirmed = true
      this.demoStep = 'night-intro'
    },
    registerNightRole(roleId: Exclude<RoleId, 'villager'>, seats: number[]) {
      const role = roleById[roleId]
      if (seats.length !== role.count) return false

      const conflictingSeat = seats.some(
        (seat) => this.assignments[seat] && this.assignments[seat] !== roleId,
      )
      if (conflictingSeat) return false

      for (const seat of seatNumbers(demoBoard.playerCount)) {
        if (this.assignments[seat] === roleId) delete this.assignments[seat]
      }
      for (const seat of seats) this.assignments[seat] = roleId

      this.addEvent('身份同步', `${role.name}登记为 ${seats.join('、')} 号`, 'night')
      const specialRolesComplete = identityOrder.every(
        (item) => this.assignedSeatsByRole(item.roleId).length === roleById[item.roleId].count,
      )
      if (specialRolesComplete) {
        for (const seat of seatNumbers(demoBoard.playerCount)) {
          if (!this.assignments[seat]) this.assignments[seat] = 'villager'
        }
        this.identityConfirmed = this.identityComplete
      }
      return true
    },
    addEvent(label: string, detail: string, tone: DemoEvent['tone']) {
      this.eventCounter += 1
      this.events.push({ id: `event-${this.eventCounter}`, label, detail, tone })
    },
    setDemoStep(step: DemoStep) {
      this.demoStep = step
    },
    confirmNightIntro() {
      this.setDemoStep('wolves')
    },
    confirmWolfTarget(seat: number | null) {
      if (!seat || this.deadSeats.includes(seat)) return false
      this.selections.wolfTarget = seat
      this.addEvent('狼人行动', `狼人选择了 ${seat} 号作为演示目标`, 'night')
      this.setDemoStep('seer')
      return true
    },
    confirmSeerTarget(seat: number | null) {
      if (!seat || this.deadSeats.includes(seat)) return false
      this.selections.seerTarget = seat
      this.selections.seerResultRevealed = false
      this.addEvent('预言家查验', `预言家查验了 ${seat} 号`, 'night')
      this.setDemoStep('seer-result')
      return true
    },
    confirmSeerResultSeen() {
      this.selections.seerResultRevealed = false
      this.setDemoStep('witch-info')
    },
    confirmWitchInfo() {
      this.setDemoStep('witch-antidote')
    },
    confirmWitchSave(use: boolean) {
      this.selections.witchSave = use
      this.addEvent('女巫解药', use ? '女巫在演示中使用了解药' : '女巫没有使用解药', 'night')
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
      )
      this.setDemoStep('hunter-check')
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
      this.addEvent('第一夜结算', detail, 'result')
      this.setDemoStep('dawn')
    },
    confirmDawn() {
      this.setDemoStep('day-exile')
    },
    confirmExile(seat: number | null) {
      if (!seat || this.deadSeats.includes(seat)) return false
      this.selections.exileTarget = seat
      this.deadSeats = [...new Set([...this.deadSeats, seat])].sort((a, b) => a - b)
      this.addEvent('白天放逐', `${seat} 号被记录为最终放逐玩家`, 'day')
      this.setDemoStep('day-result')
      return true
    },
    previewNextNight() {
      this.round = 2
      this.addEvent('进入第二夜', '演示流程已验证昼夜衔接', 'night')
      this.setDemoStep('next-night')
    },
    finishDemo() {
      this.addEvent('演示结束', 'Phase 1 完整主持路径已走通', 'result')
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
        'witch-info': 'seer-result',
        'witch-antidote': 'witch-info',
        'witch-poison': 'witch-antidote',
        'hunter-check': 'witch-poison',
        'night-resolve': 'hunter-check',
        dawn: 'night-resolve',
        'day-exile': 'dawn',
        'day-result': 'day-exile',
        'next-night': 'day-result',
      }
      const destination = previous[this.demoStep]
      if (destination) this.demoStep = destination
    },
    replaySameConfig() {
      const config = { boardId: this.config.boardId, rules: { ...this.config.rules } }
      this.$reset()
      this.created = true
      this.configConfirmed = true
      this.config = config
    },
    returnHome() {
      this.$reset()
    },
  },
})
