import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import EndGamePanel from '@/components/dual/EndGamePanel.vue'
import GodToolbox from '@/components/dual/GodToolbox.vue'
import { firstDualBoardPreset } from '@/domain/dualBoardPresets'
import type { DualMatchVariants, DualRoleId, DualSeatAssignment } from '@/domain/dualGame'
import { renderVoteAnnouncement, renderVoteVoters } from '@/i18n'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'
import { castVotes, exileByVote } from '@/test/dualVoteHelper'
import { mountView } from '@/test/viewHarness'
import DualGameView from '@/views/DualGameView.vue'
import DualSetupView from '@/views/DualSetupView.vue'
import DualSummaryView from '@/views/DualSummaryView.vue'

type Assignments = Record<number, DualSeatAssignment>

// 6 号（白痴 + 定序王子）是唯一的金宝宝。
const fixedAssignments = (overrides: Assignments = {}): Assignments => ({
  2: { upper: 'wolf', lower: 'crow' },
  3: { upper: 'seer', lower: 'wolf_king' },
  4: { upper: 'witch', lower: 'bomb' },
  5: { upper: 'hunter', lower: 'gravedigger' },
  6: { upper: 'idiot', lower: 'sequence_prince' },
  7: { upper: 'hidden_wolf', lower: 'elder' },
  ...overrides,
})

const doubleWolf: Assignments = {
  2: { upper: 'wolf', lower: 'wolf_king' },
  3: { upper: 'seer', lower: 'crow' },
}

const configureFixed = (variants: Partial<DualMatchVariants> = {}) => {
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

/** 固定板已完成首夜登记，停在第二夜开始前。 */
const readyFixed = (
  options: {
    assignments?: Assignments
    moderatorRole?: DualRoleId
    dead?: string[]
    variants?: Partial<DualMatchVariants>
  } = {},
) => {
  const game = configureFixed(options.variants)
  game.$patch({
    assignments: fixedAssignments(options.assignments),
    moderatorRole: options.moderatorRole ?? 'old_rogue',
    goldBabyMarkers: [6],
  })
  expect(game.confirmIdentities()).toBe(true)
  game.$patch({ round: 2, deadIdentityKeys: options.dead ?? [], sheriffElectionCompleted: true })
  return game
}

type Game = ReturnType<typeof useDualGameStore>

interface NightPlan {
  wolf?: number | null
  pierce?: boolean
  charm?: number | null
  save?: boolean
  poison?: number | null
}

/** 按页面同样的 action 顺序走完一夜，停在统一结算前。 */
const playNight = (game: Game, plan: NightPlan = {}, stopAt: string = 'night-resolve') => {
  for (let guard = 0; guard < 40 && game.step !== stopAt; guard += 1) {
    switch (game.step) {
      case 'night-intro':
        game.beginNight()
        break
      case 'elder':
        game.confirmElderTarget(null)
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
      case 'crow':
        game.confirmCrowTarget(null)
        break
      case 'gravedigger':
        game.confirmGravediggerInfo()
        break
      case 'seer':
        if (game.isRoleActive('seer')) game.confirmSeerTarget(1)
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

const pendingKeys = (game: Game) =>
  game.settlementWindow?.pendingDeaths.map((death) => death.identityKey) ?? []

describe('2026-12-22 至 23 日确认的双身份规则', () => {
  beforeEach(() => setActivePinia(createPinia()))

  describe('胜负与结束游戏', () => {
    const wolfFirst = () => {
      const game = readyFixed({ dead: ['3:upper', '3:lower', '7:upper', '6:upper'] })
      playNight(game, { wolf: 6, poison: 2 })
      game.resolveNight()
      return game
    }

    it('狼先达成、上帝继续后女巫毒死末狼，仍以先达成的狼人为准', () => {
      const game = wolfFirst()
      expect(game.currentVictoryCandidate?.winner).toBe('wolf')
      game.continueSettlement()
      expect(game.currentVictoryCandidate?.winner).toBe('good')
      expect(game.decisiveVictory?.winner).toBe('wolf')

      expect(game.endGame('wolf')).toBe(true)
      expect(game.result).toMatchObject({
        winner: 'wolf',
        reason: { code: 'all-gold-babies-dead', effectType: 'wolf-attack' },
      })
    })

    it('越过决胜点后，后续任何步骤都还能按该结果结束，撤销可恢复', () => {
      const game = readyFixed({ dead: ['6:upper'] })
      playNight(game, { wolf: 6 })
      game.resolveNight()
      game.continueSettlement()
      game.closeSettlementWindow()
      game.confirmDawn()
      expect(game.step).toBe('day-vote')
      expect(game.currentVictoryCandidate).toBeNull()
      expect(game.decisiveVictory?.winner).toBe('wolf')

      expect(game.endGame('wolf')).toBe(true)
      expect(game.step).toBe('game-over')
      expect(game.result?.reason).toEqual({
        code: 'all-gold-babies-dead',
        effectType: 'wolf-attack',
      })
      expect(game.endGame('good')).toBe(false)

      expect(game.undo()).toBe(true)
      expect(game.step).toBe('day-vote')
      expect(game.result).toBeNull()
      expect(game.decisiveVictory?.winner).toBe('wolf')
    })

    it('结束时只追加一条结束记录，未结算的效果不再执行', () => {
      const game = wolfFirst()
      const before = game.events.length
      game.endGame('wolf')

      expect(game.events).toHaveLength(before + 1)
      expect(game.events.at(-1)?.type).toBe('game-completed')
      expect(game.settlementWindow?.effects.at(-1)).toMatchObject({
        type: 'poison',
        status: 'skipped',
      })
      expect(game.deadIdentityKeys).toContain('6:lower')
      expect(game.deadIdentityKeys).not.toContain('2:upper')
    })

    it('没有候选胜负时，上帝也可以直接判第三方胜利', () => {
      const game = readyFixed()
      playNight(game, { wolf: 5 }, 'witch-info')
      expect(game.endGame('third-party')).toBe(true)
      expect(game.result).toMatchObject({
        winner: 'third-party',
        reason: { code: 'moderator-decision' },
      })
      expect(game.settlementWindow?.status).toBe('closed')
      expect(game.deadIdentityKeys).toEqual([])
    })

    it('结束面板提供狼人、好人、第三方和平局，并标出系统裁定', async () => {
      const game = wolfFirst()
      const panel = mount(EndGamePanel)
      for (const winner of ['wolf', 'good', 'third-party', 'draw']) {
        expect(panel.find(`[data-testid="dual-end-${winner}"]`).exists()).toBe(true)
      }
      expect(panel.get('[data-testid="dual-end-wolf"]').text()).toContain('系统裁定')
      expect(panel.get('[data-testid="dual-end-good"]').text()).not.toContain('系统裁定')

      await panel.get('[data-testid="dual-end-third-party"]').trigger('click')
      expect(game.result?.winner).toBe('third-party')
      panel.unmount()
    })

    it('复盘只在第一个决胜点上标注，并能显示第三方胜利', async () => {
      const { wrapper } = await mountView(DualSummaryView, '/dual/summary', () => {
        const game = wolfFirst()
        game.continueSettlement()
        game.endGame('third-party')
      })
      expect(wrapper.text().match(/【决胜点】/g)).toHaveLength(1)
      expect(wrapper.text()).toContain('第三方胜利')
      wrapper.unmount()
    })
  })

  describe('Super Admin 修正身份', () => {
    it('登记完成后改成牌池外身份，下一夜不会要求重新登记', async () => {
      const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
        const game = readyFixed()
        game.adminUpdateIdentity(3, 'upper', 'villager', true)
        playNight(game, {}, 'seer')
      })
      const game = useDualGameStore()
      expect(wrapper.text()).not.toContain('登记预言家')
      expect(
        wrapper.get('[data-testid="dual-continue"]').attributes('disabled'),
      ).toBeUndefined()
      await wrapper.get('[data-testid="dual-continue"]').trigger('click')
      expect(game.step).toBe('night-resolve')
      wrapper.unmount()
    })

    it('改出第二张普狼后，狼人环节直接选目标，不会清空任何牌', async () => {
      const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
        const game = readyFixed()
        game.adminUpdateIdentity(4, 'lower', 'wolf', true)
        playNight(game, {}, 'wolves')
      })
      const game = useDualGameStore()
      expect(wrapper.text()).not.toContain('登记普狼')
      await wrapper.get('[data-identity-key="5:upper"]').trigger('click')
      await wrapper.get('[data-testid="dual-continue"]').trigger('click')
      expect(game.selections.wolfTarget).toBe(5)
      expect(game.assignments[4]).toEqual({ upper: 'witch', lower: 'wolf' })
      wrapper.unmount()
    })

    it('改成本局未选入的狼美人后，会载入她的夜间步骤', () => {
      const game = readyFixed()
      game.adminUpdateIdentity(2, 'upper', 'wolf_beauty', true)
      playNight(game, { wolf: 5 }, 'wolf-beauty-charm')
      expect(game.confirmWolfBeautyCharm(5)).toBe(true)
    })

    it('修正触发胜负条件时只产生候选，不会直接结束游戏', () => {
      const game = readyFixed({ dead: ['2:upper', '7:upper', '3:upper'] })
      game.$patch({ step: 'day-vote' })
      game.adminUpdateIdentity(3, 'lower', 'wolf_king', false)
      expect(game.step).toBe('day-vote')
      expect(game.result).toBeNull()
      expect(game.decisiveVictory).toMatchObject({
        winner: 'good',
        reason: { code: 'admin-all-wolves-dead' },
      })
      expect(game.events.at(-1)?.type).toBe('victory-candidate')
    })

    it('复活后原决胜条件不再成立时，撤下系统裁定', () => {
      const game = readyFixed({ dead: ['6:upper'] })
      playNight(game, { wolf: 6 })
      game.resolveNight()
      game.continueSettlement()
      game.closeSettlementWindow()
      expect(game.decisiveVictory?.winner).toBe('wolf')
      game.adminUpdateIdentity(6, 'lower', 'sequence_prince', true)
      expect(game.decisiveVictory).toBeNull()
    })
  })

  describe('天亮开枪', () => {
    it('夜死猎人开枪前下牌不生效，不能射自己；白天继续后才启用', () => {
      const game = readyFixed()
      playNight(game, { wolf: 5 })
      game.resolveNight()
      game.closeSettlementWindow()
      expect(game.activeIdentityBySeat(5)).toBeNull()
      expect(game.identityLifecycle(5, 'lower')).toBe('dormant')

      game.confirmDawn()
      expect(game.step).toBe('death-shot')
      expect(game.confirmDeathShot(5)).toBe(false)
      expect(game.confirmDeathShot(2)).toBe(true)
      expect(pendingKeys(game)).toEqual(['2:upper'])
      expect(game.activeIdentityBySeat(5)).toBeNull()

      expect(game.closeSettlementWindow()).toBe(true)
      expect(game.step).toBe('day-vote')
      expect(game.activeIdentityBySeat(5)).toEqual({ slot: 'lower', roleId: 'gravedigger' })
    })

    it('放弃开枪后下牌同样正常启用', () => {
      const game = readyFixed()
      playNight(game, { wolf: 5 })
      game.resolveNight()
      game.closeSettlementWindow()
      game.confirmDawn()
      expect(game.confirmDeathShot(null)).toBe(true)
      expect(game.closeSettlementWindow()).toBe(true)
      expect(game.activeIdentityBySeat(5)?.slot).toBe('lower')
    })
  })

  describe('炸弹与死后技能', () => {
    const bombBeauty = (bombDeathAllowsSkills: boolean) => {
      const game = readyFixed({ variants: { bombDeathAllowsSkills } })
      game.adminUpdateIdentity(2, 'upper', 'wolf_beauty', true)
      playNight(game, { charm: 5 })
      game.pendingBomb = { sourceIdentityKey: '4:lower', voterSeats: [2], detonatesOnRound: 2 }
      game.resolveNight()
      game.closeSettlementWindow()
      game.confirmDawn()
      expect(game.step).toBe('bomb-resolve')
      return game
    }

    it('默认埋没：狼美人被炸死不会带走魅惑目标，复盘写明原因', () => {
      expect(defaultDualConfig.variants.bombDeathAllowsSkills).toBe(false)
      const game = bombBeauty(false)
      expect(pendingKeys(game)).toEqual(['2:upper'])
      expect(game.events.at(-1)).toMatchObject({
        type: 'wolf-beauty-linked',
        payload: { targetIdentityId: '5:upper', status: 'suppressed' },
      })
    })

    it('设置为保留时，狼美人被炸死仍会带走魅惑目标', () => {
      expect(pendingKeys(bombBeauty(true))).toEqual(['2:upper', '5:upper'])
    })

    it('配置页默认埋没，可直接开局，也可改为保留', async () => {
      const { wrapper } = await mountView(DualSetupView, '/dual/setup')
      const start = wrapper.get('[data-testid="confirm-dual-setup"]')
      expect(start.attributes('disabled')).toBeUndefined()
      expect(wrapper.get('[data-testid="bomb-skills-suppress"]').classes()).toContain('active')
      await wrapper.get('[data-testid="bomb-skills-keep"]').trigger('click')
      expect(wrapper.get('[data-testid="bomb-skills-keep"]').classes()).toContain('active')
      wrapper.unmount()
    })
  })

  describe('天亮先开枪还是先爆炸', () => {
    // 昨天炸弹人（4 号上牌）被票出局，voters 投过她；昨夜狼刀 5 号上牌。
    const bombMorning = (
      voters: number[],
      variants: Partial<DualMatchVariants>,
      options: { assignments?: Assignments; dead?: string[] } = {},
    ) => {
      const game = readyFixed({
        assignments: { 4: { upper: 'bomb', lower: 'witch' }, ...options.assignments },
        dead: ['4:upper', ...(options.dead ?? [])],
        variants,
      })
      game.pendingBomb = {
        sourceIdentityKey: '4:upper',
        voterSeats: voters,
        detonatesOnRound: 2,
      }
      playNight(game, { wolf: 5 })
      game.resolveNight()
      game.closeSettlementWindow()
      game.confirmDawn()
      return game
    }

    it('默认先开枪，开完再引爆', () => {
      expect(defaultDualConfig.variants.bombBeforeDawnShots).toBe(false)
      const game = bombMorning([3], {})
      expect(game.step).toBe('death-shot')
      game.confirmDeathShot(null)
      game.closeSettlementWindow()
      expect(game.step).toBe('bomb-resolve')
      expect(pendingKeys(game)).toEqual(['3:upper'])
      game.closeSettlementWindow()
      expect(game.step).toBe('day-vote')
    })

    it('先爆炸时，炸弹结算关闭后才轮到猎人开枪', () => {
      const game = bombMorning([3], { bombBeforeDawnShots: true })
      expect(game.step).toBe('bomb-resolve')
      expect(pendingKeys(game)).toEqual(['3:upper'])
      expect(game.closeSettlementWindow()).toBe(true)
      expect(game.step).toBe('death-shot')
      expect(game.currentDeathShotIdentityKey).toBe('5:upper')
      expect(game.activeIdentityBySeat(3)?.slot).toBe('lower')
      game.confirmDeathShot(null)
      expect(game.closeSettlementWindow()).toBe(true)
      expect(game.step).toBe('day-vote')
    })

    it('顺序决定谁先达成胜利', () => {
      const lastLives = { dead: ['3:upper', '3:lower', '7:upper', '6:upper'] }
      const shotFirst = bombMorning([6], {}, lastLives)
      shotFirst.confirmDeathShot(2)
      expect(shotFirst.decisiveVictory?.winner).toBe('good')

      setActivePinia(createPinia())
      const bombFirst = bombMorning([6], { bombBeforeDawnShots: true }, lastLives)
      expect(bombFirst.decisiveVictory?.winner).toBe('wolf')
      bombFirst.continueSettlement()
      bombFirst.closeSettlementWindow()
      bombFirst.confirmDeathShot(2)
      expect(bombFirst.decisiveVictory?.winner).toBe('wolf')
    })

    it('投过炸弹人的猎人昨夜已死：先开枪会炸到下牌，先爆炸则炸不到', () => {
      const shotFirst = bombMorning([5], {})
      shotFirst.confirmDeathShot(null)
      shotFirst.closeSettlementWindow()
      expect(pendingKeys(shotFirst)).toEqual(['5:lower'])

      setActivePinia(createPinia())
      const bombFirst = bombMorning([5], { bombBeforeDawnShots: true })
      expect(pendingKeys(bombFirst)).toEqual([])
      bombFirst.closeSettlementWindow()
      expect(bombFirst.currentDeathShotIdentityKey).toBe('5:upper')
      bombFirst.confirmDeathShot(null)
      bombFirst.closeSettlementWindow()
      expect(bombFirst.activeIdentityBySeat(5)?.slot).toBe('lower')
    })

    it('两个配置互不影响：被炸死的猎人按死后技能设置决定能否开枪', () => {
      // 5 号上牌是昨夜被刀的狼王，3 号上牌是投过炸弹人的猎人。
      const guns = {
        assignments: {
          3: { upper: 'hunter', lower: 'seer' },
          5: { upper: 'wolf_king', lower: 'gravedigger' },
        } satisfies Assignments,
      }
      const kept = bombMorning(
        [3],
        { bombBeforeDawnShots: true, bombDeathAllowsSkills: true },
        guns,
      )
      expect(kept.currentDeathShotIdentityKey).toBe('3:upper')
      kept.confirmDeathShot(null)
      kept.closeSettlementWindow()
      expect(kept.currentDeathShotIdentityKey).toBe('5:upper')

      setActivePinia(createPinia())
      const suppressed = bombMorning([3], { bombBeforeDawnShots: true }, guns)
      expect(suppressed.step).toBe('bomb-resolve')
      suppressed.closeSettlementWindow()
      expect(suppressed.currentDeathShotIdentityKey).toBe('5:upper')
    })

    it('配置页可以选择顺序，并写入本局配置', async () => {
      const { wrapper } = await mountView(DualSetupView, '/dual/setup')
      expect(wrapper.get('[data-testid="dawn-shot-first"]').classes()).toContain('active')
      await wrapper.get('[data-testid="dawn-bomb-first"]').trigger('click')
      await wrapper.get('[data-testid="confirm-dual-setup"]').trigger('click')
      await nextTick()
      document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--primary')?.click()
      await nextTick()
      expect(useDualGameStore().config.variants).toMatchObject({
        bombBeforeDawnShots: true,
        bombDeathAllowsSkills: false,
      })
      wrapper.unmount()
    })
  })

  describe('双狼刀穿', () => {
    const pierceBoard = (wolfPiercing = true) =>
      readyFixed({ assignments: doubleWolf, variants: { wolfPiercing } })

    it('上帝选择刀穿时上下牌都死亡，不选则只死上牌', () => {
      const pierced = pierceBoard()
      playNight(pierced, { wolf: 4, pierce: true })
      pierced.resolveNight()
      expect(pendingKeys(pierced)).toEqual(['4:upper', '4:lower'])
      pierced.closeSettlementWindow()
      expect(pierced.isPlayerOut(4)).toBe(true)

      setActivePinia(createPinia())
      const normal = pierceBoard()
      playNight(normal, { wolf: 4 })
      normal.resolveNight()
      expect(pendingKeys(normal)).toEqual(['4:upper'])
    })

    it('解药只救一张牌：上牌死、下牌活', () => {
      const game = pierceBoard()
      playNight(game, { wolf: 6, pierce: true, save: true })
      game.resolveNight()
      expect(pendingKeys(game)).toEqual(['6:upper'])
      game.closeSettlementWindow()
      expect(game.activeIdentityBySeat(6)).toEqual({ slot: 'lower', roleId: 'sequence_prince' })
    })

    it('开关关闭、没有双狼玩家或目标只剩一张牌时，不能刀穿', () => {
      const disabled = pierceBoard(false)
      playNight(disabled, {}, 'wolves')
      expect(disabled.confirmWolfTarget(4, true)).toBe(false)

      setActivePinia(createPinia())
      const noDoubleWolf = readyFixed({ variants: { wolfPiercing: true } })
      playNight(noDoubleWolf, {}, 'wolves')
      expect(noDoubleWolf.confirmWolfTarget(4, true)).toBe(false)

      setActivePinia(createPinia())
      const lastLife = pierceBoard()
      lastLife.$patch({ deadIdentityKeys: ['4:upper'] })
      playNight(lastLife, {}, 'wolves')
      expect(lastLife.confirmWolfTarget(4, true)).toBe(false)
      expect(lastLife.confirmWolfTarget(1, true)).toBe(false)
      expect(lastLife.confirmWolfTarget(4)).toBe(true)
    })

    it('刀穿按下牌死亡计算，下牌猎人天亮可以开枪', () => {
      const game = readyFixed({
        assignments: { ...doubleWolf, 5: { upper: 'gravedigger', lower: 'hunter' } },
        variants: { wolfPiercing: true },
      })
      playNight(game, { wolf: 5, pierce: true })
      game.resolveNight()
      expect(pendingKeys(game)).toEqual(['5:upper', '5:lower'])
      game.closeSettlementWindow()
      game.confirmDawn()
      expect(game.step).toBe('death-shot')
      expect(game.currentDeathShotIdentityKey).toBe('5:lower')
      expect(game.confirmDeathShot(2)).toBe(true)
      expect(pendingKeys(game)).toEqual(['2:upper'])
    })

    it('狼人环节选中目标后可以切换刀穿，天亮按失去两张牌公布', async () => {
      const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
        playNight(pierceBoard(), {}, 'wolves')
      })
      const game = useDualGameStore()
      expect(wrapper.find('[data-testid="dual-pierce"]').exists()).toBe(false)
      await wrapper.get('[data-identity-key="4:upper"]').trigger('click')
      await wrapper.get('[data-testid="dual-pierce"]').trigger('click')
      await wrapper.get('[data-testid="dual-continue"]').trigger('click')
      expect(
        game.settlementWindow?.effects.flatMap((effect) => effect.targetIdentityKeys),
      ).toEqual(['4:upper', '4:lower'])

      playNight(game)
      game.resolveNight()
      game.closeSettlementWindow()
      await nextTick()
      expect(wrapper.text()).toContain('4 号失去两张身份牌')
      wrapper.unmount()
    })
  })

  describe('Super Admin 判死的后续', () => {
    const onDayVote = (options: Parameters<typeof readyFixed>[0] = {}) => {
      const game = readyFixed(options)
      game.$patch({ step: 'day-vote', sheriffSeat: 5, sheriffIdentityKey: '5:upper' })
      return game
    }

    it('允许开枪时先开枪、再移交警徽，然后回到原步骤', () => {
      const game = onDayVote()
      expect(game.adminUpdateIdentity(5, 'upper', 'hunter', false, true)).toBe(true)
      expect(game.events.at(-1)).toMatchObject({
        type: 'admin-identity-updated',
        payload: { deathSkillAllowed: true },
      })
      expect(game.step).toBe('death-shot')
      expect(game.confirmDeathShot(5)).toBe(false)
      expect(game.confirmDeathShot(4)).toBe(true)
      expect(pendingKeys(game)).toEqual(['4:upper'])

      expect(game.closeSettlementWindow()).toBe(true)
      expect(game.step).toBe('sheriff-transfer')
      expect(game.activeIdentityBySeat(5)).toBeNull()
      expect(game.confirmSheriffTransfer(5)).toBe(false)
      expect(game.confirmSheriffTransfer(6)).toBe(true)

      expect(game.step).toBe('day-vote')
      expect(game.sheriffIdentityKey).toBe('6:upper')
      expect(game.deadIdentityKeys).toEqual(['5:upper', '4:upper'])
      expect(game.activeIdentityBySeat(5)?.slot).toBe('lower')
    })

    it('不允许开枪时直接处理警徽', () => {
      const game = onDayVote()
      game.adminUpdateIdentity(5, 'upper', 'hunter', false, false)
      expect(game.step).toBe('sheriff-transfer')
      expect(game.confirmSheriffTransfer(null)).toBe(true)
      expect(game.step).toBe('day-vote')
      expect(game.sheriffSeat).toBeNull()
    })

    it('夜里判死时，警徽在夜间结束前处理，开枪留到天亮', () => {
      const game = readyFixed()
      game.$patch({ sheriffSeat: 5, sheriffIdentityKey: '5:upper' })
      playNight(game, {}, 'witch-info')
      game.adminUpdateIdentity(5, 'upper', 'hunter', false, true)
      expect(game.step).toBe('witch-info')

      playNight(game)
      game.resolveNight()
      game.closeSettlementWindow()
      expect(game.step).toBe('sheriff-transfer')
      expect(game.confirmSheriffTransfer(6)).toBe(true)
      expect(game.step).toBe('dawn')
      game.confirmDawn()
      expect(game.step).toBe('death-shot')
      expect(game.confirmDeathShot(null)).toBe(true)
      expect(game.closeSettlementWindow()).toBe(true)
      expect(game.step).toBe('day-vote')
    })

    it('放逐结算进行中判死，等当前窗口关闭时接着处理', () => {
      const game = onDayVote()
      game.adminUpdateIdentity(4, 'lower', 'wolf_king', true)
      exileByVote(game, 2)
      expect(game.step).toBe('day-result')
      game.adminUpdateIdentity(5, 'upper', 'hunter', false, true)
      expect(game.step).toBe('day-result')
      expect(game.closeSettlementWindow()).toBe(false)
      expect(game.step).toBe('death-shot')
      game.confirmDeathShot(null)
      expect(game.closeSettlementWindow()).toBe(true)
      expect(game.step).toBe('sheriff-transfer')
      expect(game.confirmSheriffTransfer(null)).toBe(true)
      expect(game.step).toBe('day-result')
      expect(game.settlementWindow?.status).toBe('closed')
    })

    it('允许时狼美人带走魅惑目标；再次修正已死的猎人不会丢掉开枪', () => {
      const beauty = readyFixed()
      beauty.adminUpdateIdentity(2, 'upper', 'wolf_beauty', true)
      playNight(beauty, { charm: 4 })
      beauty.resolveNight()
      beauty.closeSettlementWindow()
      beauty.confirmDawn()
      beauty.adminUpdateIdentity(2, 'upper', 'wolf_beauty', false, true)
      expect(pendingKeys(beauty)).toEqual(['4:upper'])
      expect(beauty.closeSettlementWindow()).toBe(true)
      expect(beauty.step).toBe('day-vote')

      setActivePinia(createPinia())
      const hunter = readyFixed()
      playNight(hunter, { wolf: 5 })
      hunter.resolveNight()
      hunter.closeSettlementWindow()
      hunter.adminUpdateIdentity(5, 'upper', 'hunter', false)
      hunter.confirmDawn()
      expect(hunter.step).toBe('death-shot')
    })

    it('工具箱带出当前身份，判死枪牌前必须先回答是否允许死后技能', async () => {
      onDayVote()
      const game = useDualGameStore()
      const toolbox = mount(GodToolbox)
      const [seat] = toolbox.findAll('.dual-admin-fields input')
      await seat!.setValue(5)
      const [, role, alive] = toolbox.findAll('.dual-admin-fields select')
      expect((role!.element as HTMLSelectElement).value).toBe('hunter')
      expect(toolbox.find('[data-testid="admin-skill-allow"]').exists()).toBe(false)

      await alive!.findAll('option')[1]!.setValue()
      const apply = toolbox.get('[data-testid="admin-apply"]')
      expect(apply.attributes('disabled')).toBeDefined()
      await toolbox.get('[data-testid="admin-skill-allow"]').trigger('click')
      expect(apply.attributes('disabled')).toBeUndefined()
      await apply.trigger('click')
      expect(game.step).toBe('death-shot')
      expect(game.assignments[5]?.upper).toBe('hunter')
      toolbox.unmount()
    })
  })

  describe('逐票与计票', () => {
    const voting = (options: Parameters<typeof readyFixed>[0] = {}) => {
      const game = readyFixed(options)
      game.$patch({ step: 'day-vote' })
      return game
    }
    const totals = (game: Game) =>
      game.dayVoteRecord?.totals.map(({ targetSeat, votes }) => [targetSeat, votes])

    it('警长计 1.5 票、乌鸦 +1 票，并直接算出放逐目标', () => {
      const game = voting()
      game.$patch({
        sheriffSeat: 3,
        sheriffIdentityKey: '3:upper',
        crowMarkedSeat: 5,
        crowMarkedRound: 2,
      })
      expect(castVotes(game, { 2: 4, 6: 4, 3: 5 })).toBe(true)
      expect(totals(game)).toEqual([
        [5, 2.5],
        [4, 2],
      ])
      expect(renderVoteVoters(game.dayVoteRecord!.totals[0]!, 'zh-CN')).toBe(
        '3号（警长 1.5 票）、乌鸦 +1 票',
      )
      expect(renderVoteAnnouncement(game.dayVoteRecord!, 'zh-CN')).toBe('5 号 2.5 票出局')
      game.confirmVoteResult()
      expect(game.selections.exileTargetIdentityKey).toBe('5:upper')
    })

    it('PK 重投时警长票和乌鸦票仍有效，乌鸦只加给台上的目标', () => {
      const game = voting()
      game.$patch({
        sheriffSeat: 3,
        sheriffIdentityKey: '3:upper',
        crowMarkedSeat: 5,
        crowMarkedRound: 2,
      })
      castVotes(game, { 2: 4, 6: 4 })
      expect(totals(game)).toEqual([
        [4, 2],
        [5, 1],
      ])
      expect(game.undo()).toBe(true)
      castVotes(game, { 2: 4, 6: 4, 7: 5 })
      expect(game.dayVoteRecord?.outcome).toBe('tie')
      game.confirmVoteResult()
      expect(game.dayVoteVoterSeats).toEqual([2, 3, 6, 7])

      castVotes(game, { 2: 4, 6: 4, 3: 5 })
      expect(game.dayVoteRecord?.stage).toBe('pk')
      expect(totals(game)).toEqual([
        [5, 2.5],
        [4, 2],
      ])
    })

    it('1 号上帝不投票，但仍可以被投出局', () => {
      const game = voting()
      expect(game.dayVoteVoterSeats).toEqual([2, 3, 4, 5, 6, 7])
      const withModeratorBallot = [1, 2, 3, 4, 5, 6, 7].map((voterSeat) => ({
        voterSeat,
        targetSeat: null,
      }))
      expect(game.submitDayVote(withModeratorBallot)).toBe(false)

      expect(castVotes(game, { 2: 1, 3: 1 })).toBe(true)
      expect(game.confirmVoteResult()).toBe(true)
      expect(game.selections.exileTargetIdentityKey).toBe('1:god')
    })

    it('录票时 1 号标为不投票且不能点选', async () => {
      const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
        voting()
      })
      const moderator = wrapper.get('.ballot-board [data-seat="1"]')
      expect(moderator.text()).toContain('不投票')
      expect(moderator.attributes('disabled')).toBeDefined()
      expect(wrapper.get('[data-testid="dual-ballot-progress"]').text()).toMatch(/0\s*\/\s*6 人/)
      wrapper.unmount()
    })

    it('存活玩家全部上了 PK 台时没人能投票，本轮无人出局', () => {
      const game = voting()
      castVotes(game, { 2: 3, 3: 2, 4: 5, 5: 4, 6: 7, 7: 6 })
      expect(game.confirmVoteResult()).toBe(true)
      expect(game.dayVoteTieCandidateSeats).toEqual([2, 3, 4, 5, 6, 7])
      expect(game.dayVoteVoterSeats).toEqual([])
      expect(castVotes(game, {})).toBe(true)
      expect(game.confirmVoteResult()).toBe(true)
      expect(game.step).toBe('day-result')
      expect(game.selections.exileTarget).toBeNull()
    })

    it('必须每人一票或弃票；全部弃票时无人出局', () => {
      const game = voting()
      expect(game.submitDayVote([{ voterSeat: 2, targetSeat: 3 }])).toBe(false)
      expect(castVotes(game, {})).toBe(true)
      expect(game.dayVoteRecord?.outcome).toBe('no-votes')
      expect(game.confirmVoteResult()).toBe(true)
      expect(game.step).toBe('day-result')
      expect(game.selections.exileTarget).toBeNull()
      game.beginNextRound()
      expect(game.dayVoteRecord).toBeNull()
    })

    it('首次投票平票时先询问定序王子；发动则全部重投，不发动才进 PK，PK 后不再问', () => {
      const prince = { 6: { upper: 'sequence_prince', lower: 'idiot' } } satisfies Assignments
      const used = voting({ assignments: prince })
      castVotes(used, { 5: 2, 3: 4 })
      used.confirmVoteResult()
      expect(used.step).toBe('sequence-prince-decision')
      expect(used.confirmSequencePrince(true)).toBe(true)
      expect(used.step).toBe('day-vote')
      expect(used.dayVoteTieCount).toBe(0)
      expect(used.dayVoteVoterSeats).toEqual([2, 3, 4, 5, 6, 7])
      expect(used.events.at(-1)).toMatchObject({
        payload: { decision: 'revote', originalTargetIdentityIds: ['2:upper', '4:upper'] },
      })

      setActivePinia(createPinia())
      const declined = voting({ assignments: prince })
      castVotes(declined, { 5: 2, 3: 4 })
      declined.confirmVoteResult()
      expect(declined.confirmSequencePrince(false)).toBe(true)
      expect(declined.dayVoteTieCandidateSeats).toEqual([2, 4])
      castVotes(declined, { 5: 2 })
      declined.confirmVoteResult()
      expect(declined.step).toBe('day-result')
    })

    it('炸弹人按逐票结果锁定投票者，乌鸦加票不算投票者', () => {
      const game = voting({ assignments: { 4: { upper: 'bomb', lower: 'witch' } } })
      game.$patch({ crowMarkedSeat: 4, crowMarkedRound: 2 })
      castVotes(game, { 2: 4, 7: 4 })
      game.confirmVoteResult()
      game.closeSettlementWindow()
      expect(game.pendingBomb?.voterSeats).toEqual([2, 7])
    })

    it('复盘写出谁投了谁、总票数、乌鸦加票和弃票', async () => {
      const { wrapper } = await mountView(DualSummaryView, '/dual/summary', () => {
        const game = voting()
        game.$patch({ crowMarkedSeat: 5, crowMarkedRound: 2 })
        castVotes(game, { 2: 5, 3: 4 })
        game.endGame('good')
      })
      expect(wrapper.text()).toContain(
        '第一次投票：5号上牌猎人 2 票（2号、乌鸦 +1 票）；4号上牌女巫 1 票（3号）；弃票：4、5、6、7。5 号 2 票出局。',
      )
      wrapper.unmount()
    })
  })

  describe('夜间信息与目标限制', () => {
    it('撤销最后一次身份登记后，可以重新登记', async () => {
      const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
        const game = configureFixed()
        game.$patch({
          assignments: fixedAssignments({ 3: { upper: null, lower: 'wolf_king' } }),
          moderatorRole: 'old_rogue',
          goldBabyMarkers: [6],
          step: 'seer',
        })
        game.registerRole('seer', ['3:upper'])
      })
      const game = useDualGameStore()
      expect(game.identityConfirmed).toBe(true)
      await wrapper.get('[data-testid="dual-undo"]').trigger('click')
      expect(game.identityConfirmed).toBe(false)
      expect(wrapper.text()).toContain('登记预言家身份牌')
      wrapper.unmount()
    })

    it('昨天无人放逐时，守墓人看不到更早的放逐身份', () => {
      const game = readyFixed({ dead: ['3:upper', '5:upper'] })
      game.$patch({ step: 'dawn' })
      game.confirmDawn()
      exileByVote(game, 2)
      game.closeSettlementWindow()
      game.beginNextRound()
      expect(game.gravediggerResult?.identityKey).toBe('2:upper')

      playNight(game)
      game.resolveNight()
      game.closeSettlementWindow()
      game.confirmDawn()
      castVotes(game, {})
      game.confirmVoteResult()
      game.beginNextRound()
      expect(game.gravediggerResult).toBeNull()
    })

    it('长老和乌鸦空选一夜后，可以再选之前的玩家', () => {
      const game = readyFixed({ dead: ['7:upper', '2:upper'] })
      game.$patch({ step: 'elder' })
      expect(game.confirmElderTarget(3)).toBe(true)
      game.$patch({ step: 'elder', round: 3 })
      expect(game.confirmElderTarget(3)).toBe(false)
      expect(game.confirmElderTarget(null)).toBe(true)
      game.$patch({ step: 'elder', round: 4 })
      expect(game.confirmElderTarget(3)).toBe(true)

      game.$patch({ step: 'crow', round: 2 })
      expect(game.confirmCrowTarget(4)).toBe(true)
      game.$patch({ step: 'crow', round: 3 })
      expect(game.confirmCrowTarget(null)).toBe(true)
      game.$patch({ step: 'crow', round: 4 })
      expect(game.confirmCrowTarget(4)).toBe(true)
    })

    it('首夜隐狼学习尚未登记的预言家，登记后自动补全', () => {
      const game = configureFixed({ seerRevealsRole: true })
      game.$patch({
        assignments: fixedAssignments({ 3: { upper: null, lower: 'wolf_king' } }),
        moderatorRole: 'old_rogue',
        goldBabyMarkers: [6],
        step: 'hidden-wolf-learn',
      })
      expect(game.confirmHiddenWolfLearn(3)).toBe(true)
      expect(game.step).toBe('seer')

      expect(game.registerRole('seer', ['3:upper'])).toBe(true)
      expect(game.identityConfirmed).toBe(true)
      expect(game.hiddenWolfLearnedRole('7:upper')).toBe('seer')
      expect(game.events.find((event) => event.type === 'hidden-wolf-learned')).toMatchObject({
        payload: { targetIdentityId: '3:upper', learnedCardId: 'seer' },
      })
      game.confirmSeerTarget(7)
      expect(game.seerResult).toEqual({ camp: 'good', roleId: 'seer' })
    })
  })
})
