import { expect } from 'vitest'
import { firstDualBoardPreset } from '@/domain/dualBoardPresets'
import type { DualMatchVariants, DualRoleId, DualSeatAssignment } from '@/domain/dualGame'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'

export type Assignments = Record<number, DualSeatAssignment>
export type Game = ReturnType<typeof useDualGameStore>

// 6 号（白痴 + 定序王子）是唯一的金宝宝。
export const fixedAssignments = (overrides: Assignments = {}): Assignments => ({
  2: { upper: 'wolf', lower: 'crow' },
  3: { upper: 'seer', lower: 'wolf_king' },
  4: { upper: 'witch', lower: 'bomb' },
  5: { upper: 'hunter', lower: 'gravedigger' },
  6: { upper: 'idiot', lower: 'sequence_prince' },
  7: { upper: 'hidden_wolf', lower: 'elder' },
  ...overrides,
})

export const configureFixed = (variants: Partial<DualMatchVariants> = {}) => {
  const game = useDualGameStore()
  game.configure({
    ...defaultDualConfig,
    boardPresetId: firstDualBoardPreset.id,
    cardCounts: { ...firstDualBoardPreset.cardCounts },
    variants: {
      ...defaultDualConfig.variants,
      rolePriority: [...defaultDualConfig.variants.rolePriority],
      ...variants,
    },
  })
  return game
}

/** 固定板已完成首夜登记，停在第二夜开始前；`round: 1` 时停在首夜开始前，之后有警长竞选。 */
export const readyFixed = (
  options: {
    assignments?: Assignments
    moderatorRole?: DualRoleId
    dead?: string[]
    variants?: Partial<DualMatchVariants>
    round?: 1 | 2
  } = {},
) => {
  const game = configureFixed(options.variants)
  game.$patch({
    assignments: fixedAssignments(options.assignments),
    moderatorRole: options.moderatorRole ?? 'old_rogue',
    goldBabyMarkers: [6],
  })
  expect(game.confirmIdentities()).toBe(true)
  const round = options.round ?? 2
  game.$patch({
    round,
    deadIdentityKeys: options.dead ?? [],
    sheriffElectionCompleted: round > 1,
  })
  return game
}

interface NightPlan {
  wolf?: number | null
  pierce?: boolean
  charm?: number | null
  save?: boolean
  poison?: number | null
  silence?: number | null
  curse?: number | null
}

/** 按页面同样的 action 顺序走完一夜，停在统一结算前。 */
export const playNight = (game: Game, plan: NightPlan = {}, stopAt: string = 'night-resolve') => {
  for (let guard = 0; guard < 40 && game.step !== stopAt; guard += 1) {
    switch (game.step) {
      case 'night-intro':
        game.beginNight()
        break
      case 'elder':
        game.confirmElderTarget(plan.silence ?? null)
        break
      case 'wolves':
        game.confirmWolfTarget(game.hasActiveWolfTeam ? (plan.wolf ?? null) : null, plan.pierce)
        break
      case 'wolf-beauty-charm':
        game.confirmWolfBeautyCharm(plan.charm ?? null)
        break
      case 'hidden-wolf-action':
        game.confirmHiddenWolfTarget(null)
        break
      case 'witch-info':
        if (game.isRoleActive('witch')) game.confirmWitchInfo()
        else game.skipInactiveRole('witch')
        break
      case 'witch-save':
        game.confirmWitchSave(plan.save ?? false)
        break
      case 'witch-poison':
        game.confirmWitchPoison(plan.poison ?? null)
        break
      case 'hunter-check':
        if (game.isRoleActive('hunter')) game.confirmHunterCheck()
        else game.skipInactiveRole('hunter')
        break
      case 'wolf-king-check':
        game.confirmFixedNightStep('wolf-king-status')
        break
      case 'sequence-prince':
        game.confirmFixedNightStep('sequence_prince')
        break
      case 'old-rogue':
        game.confirmFixedNightStep('old_rogue')
        break
      case 'bomb':
      case 'idiot':
        game.confirmFixedNightStep(game.step)
        break
      case 'crow':
        game.confirmCrowTarget(plan.curse ?? null)
        break
      case 'gravedigger':
        game.confirmGravediggerInfo()
        break
      case 'seer':
        if (game.isRoleActive('seer')) game.confirmSeerTarget(game.isPlayerOut(1) ? 4 : 1)
        else game.skipInactiveRole('seer')
        break
      case 'seer-result':
        game.acknowledgeSeerResult()
        break
      default:
        throw new Error(`playNight cannot handle step ${game.step}`)
    }
  }
  expect(game.step).toBe(stopAt)
}
