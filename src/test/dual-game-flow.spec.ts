import { flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'
import { firstDualBoardPreset } from '@/domain/dualBoardPresets'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'
import { electSheriff, exileByVote } from '@/test/dualVoteHelper'
import { mountView } from '@/test/viewHarness'
import DualGameView from '@/views/DualGameView.vue'
import DualSetupView from '@/views/DualSetupView.vue'
import DualSummaryView from '@/views/DualSummaryView.vue'

const configureDefault = (game: ReturnType<typeof useDualGameStore>) => {
  game.configure({
    ...defaultDualConfig,
    cardCounts: { ...defaultDualConfig.cardCounts },
    variants: {
      ...defaultDualConfig.variants,
      rolePriority: [...defaultDualConfig.variants.rolePriority],
    },
  })
}

const completeFirstNightRegistration = (
  game: ReturnType<typeof useDualGameStore>,
  poisonTarget: number | null = null,
) => {
  game.beginNight()
  game.confirmGoldBabies([6, 7])
  game.registerRole('wolf', ['2:upper', '3:lower'])
  game.confirmWolfTarget(7)
  game.registerRole('seer', ['3:upper'])
  game.confirmSeerTarget(2)
  game.acknowledgeSeerResult()
  game.registerRole('witch', ['4:upper'])
  game.confirmWitchInfo()
  game.confirmWitchSave(false)
  game.confirmWitchPoison(poisonTarget)
  game.registerRole('hunter', ['5:upper'])
  game.confirmHunterCheck()
  game.registerRole('elder', ['6:lower'])
  game.skipInactiveRole('elder')
}

describe('双身份游戏 Mock', () => {
  it('配置页展示正式固定 13 张牌池，并提供明确的开始游戏按钮', async () => {
    const { wrapper, router } = await mountView(DualSetupView, '/dual/setup')

    expect(wrapper.find('.board-feature').exists()).toBe(true)
    expect(wrapper.find('.role-library').exists()).toBe(true)
    expect(wrapper.text()).toContain('角色第一次睁眼时同步登记上下牌')
    expect(wrapper.get('[data-dual-role-card="wolf"] img').attributes('src')).toBeTruthy()
    expect(wrapper.find('[data-dual-role-card="hidden_wolf"]').exists()).toBe(true)
    expect(wrapper.find('[data-dual-role-card="crow"]').exists()).toBe(true)
    expect(wrapper.find('[data-dual-role-card="old_rogue"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="confirm-dual-setup"]').text()).toContain('开始游戏')
    expect(
      wrapper.get('[data-testid="confirm-dual-setup"]').attributes('disabled'),
    ).toBeUndefined()

    await wrapper.get('[data-testid="confirm-dual-setup"]').trigger('click')
    await nextTick()
    document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--primary')?.click()
    await flushPromises()

    expect(useDualGameStore().configConfirmed).toBe(true)
    expect(useDualGameStore().config.cardCounts).toEqual(firstDualBoardPreset.cardCounts)
    expect(router.currentRoute.value.path).toBe('/dual/game')
    wrapper.unmount()
  })

  it('首夜先按整位号牌标记金宝宝，再在狼人环节同步身份和狼刀', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()

    await wrapper.get('[data-testid="dual-continue"]').trigger('click')
    expect(wrapper.text()).toContain('金宝宝请睁眼')
    expect(wrapper.find('.seat-grid--round').exists()).toBe(true)
    expect(wrapper.findAll('.seat-grid--round .seat-button')).toHaveLength(6)
    expect(wrapper.find('.seat-grid--round [data-seat="1"]').exists()).toBe(false)

    await wrapper.get('.seat-grid--round [data-seat="6"]').trigger('click')
    await wrapper.get('.seat-grid--round [data-seat="7"]').trigger('click')
    await wrapper.get('[data-testid="dual-continue"]').trigger('click')

    expect(wrapper.text()).toContain('狼人请睁眼')
    expect(wrapper.findAll('.dual-round-seat')).toHaveLength(7)
    expect(wrapper.findAll('[data-identity-key]')).toHaveLength(13)
    expect(wrapper.get('[data-identity-key="1:god"]').text()).toContain('上帝 · 未知')
    expect(wrapper.get('[data-round-seat="1"]').classes()).toContain('dual-round-seat--god')
    expect(wrapper.get('[data-round-seat="6"]').classes()).toContain('dual-round-seat--gold-baby')
    expect(wrapper.get('[data-identity-key="2:upper"]').text()).toContain('未知')

    await wrapper.get('[data-identity-key="2:upper"]').trigger('click')
    await wrapper.get('[data-identity-key="3:lower"]').trigger('click')
    await wrapper.get('[data-testid="dual-continue"]').trigger('click')

    expect(game.step).toBe('wolves')
    expect(game.assignments[2]?.upper).toBe('wolf')
    expect(game.assignments[3]?.lower).toBe('wolf')
    expect(wrapper.text()).toContain('普狼身份已同步，请继续当前角色环节')
    expect(wrapper.get('[data-identity-key="2:upper"]').classes()).toContain(
      'dual-round-half--active',
    )
    expect(wrapper.get('[data-identity-key="3:lower"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-identity-key="1:god"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-identity-key="7:upper"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-identity-key="7:upper"]').trigger('click')
    await wrapper.get('[data-testid="dual-continue"]').trigger('click')
    expect(game.selections.wolfTarget).toBe(7)
    expect(game.step).toBe('seer')
    wrapper.unmount()
  })

  it('点击玩家逐票录入，唱票页显示票数，平票后进入 PK', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
      const game = useDualGameStore()
      configureDefault(game)
      game.loadDemoAssignments()
      game.$patch({ identityConfirmed: true, step: 'day-vote' })
    })
    const game = useDualGameStore()

    const continueButton = () => wrapper.get('[data-testid="dual-continue"]')
    const chooseTarget = async (target: string) => {
      document.body.querySelector<HTMLButtonElement>(`[data-ballot-target="${target}"]`)!.click()
      await nextTick()
    }
    const menuTitle = () =>
      document.body.querySelector('[data-testid="dual-ballot-menu"] strong')?.textContent

    expect(continueButton().attributes('disabled')).toBeDefined()
    await wrapper.get('[data-seat="3"]').trigger('click')
    expect(menuTitle()).toBe('3 号投给谁？')
    await chooseTarget('2')
    expect(menuTitle()).toBe('4 号投给谁？')
    await chooseTarget('2')
    await chooseTarget('4')
    await chooseTarget('4')
    await chooseTarget('abstain')
    expect(menuTitle()).toBe('2 号投给谁？')
    document.body.querySelector<HTMLElement>('.ballot-backdrop')!.dispatchEvent(
      new MouseEvent('mousedown'),
    )
    await nextTick()
    expect(wrapper.get('[data-seat="3"]').text()).toContain('投 2号')
    await wrapper.get('[data-testid="dual-abstain-rest"]').trigger('click')
    await continueButton().trigger('click')

    expect(game.step).toBe('vote-result')
    expect(wrapper.get('[data-testid="dual-vote-announcement"]').text()).toBe(
      '2 号、4 号各 2 票平票，进入 PK',
    )
    expect(wrapper.get('[data-vote-target="2"]').text()).toContain('（3号、4号）')
    expect(wrapper.get('[data-testid="dual-vote-abstained"]').text()).toBe('弃票：2号、7号')

    await wrapper.get('[data-testid="dual-undo"]').trigger('click')
    expect(game.step).toBe('day-vote')
    expect(wrapper.get('[data-seat="5"]').text()).toContain('投 4号')
    await continueButton().trigger('click')
    await continueButton().trigger('click')

    expect(game.dayVoteTieCount).toBe(1)
    expect(game.dayVoteTieCandidateSeats).toEqual([2, 4])
    expect(wrapper.text()).toContain('平票玩家 PK 重投')
    wrapper.unmount()
  })

  it('正式固定牌池可按 14 段夜序完成全部首夜身份登记', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
      const game = useDualGameStore()
      game.configure({
        ...defaultDualConfig,
        boardPresetId: firstDualBoardPreset.id,
        cardCounts: { ...firstDualBoardPreset.cardCounts },
        variants: {
          ...defaultDualConfig.variants,
          rolePriority: [...defaultDualConfig.variants.rolePriority],
        },
      })
    })
    const game = useDualGameStore()

    game.beginNight()
    game.confirmGoldBabies([6])
    expect(game.step).toBe('elder')

    game.registerRole('elder', ['2:upper'])
    game.confirmElderAction()
    expect(game.step).toBe('wolves')

    game.registerRole('wolf', ['2:lower'])
    game.registerRole('wolf_king', ['1:god'])
    game.confirmWolfTarget(7)
    expect(game.step).toBe('hidden-wolf-action')

    game.registerRole('hidden_wolf', ['3:upper'])
    game.confirmFixedNightStep('hidden-wolf-action')
    game.registerRole('witch', ['4:upper'])
    game.confirmWitchInfo()
    game.confirmWitchSave(false)
    game.confirmWitchPoison(null)
    game.registerRole('hunter', ['5:upper'])
    game.confirmHunterCheck()
    game.confirmFixedNightStep('wolf-king-status')
    game.registerRole('crow', ['3:lower'])
    game.confirmFixedNightStep('crow')
    game.registerRole('gravedigger', ['4:lower'])
    game.confirmFixedNightStep('gravedigger')
    game.registerRole('sequence_prince', ['6:upper'])
    game.confirmFixedNightStep('sequence_prince')
    game.registerRole('bomb', ['7:upper'])
    game.confirmFixedNightStep('bomb')
    game.registerRole('idiot', ['6:lower'])
    game.confirmFixedNightStep('idiot')
    game.registerRole('old_rogue', ['5:lower'])
    game.confirmFixedNightStep('old_rogue')
    expect(game.step).toBe('seer')

    game.registerRole('seer', ['7:lower'])
    expect(game.identityConfirmed).toBe(true)
    expect(game.identityErrors).toEqual([])
    game.confirmSeerTarget(2)
    game.acknowledgeSeerResult()
    expect(game.step).toBe('night-resolve')
    wrapper.unmount()
  })

  it('夜间效果先进入 pending-death，窗口关闭后才启用下牌', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()
    completeFirstNightRegistration(game, 6)

    expect(game.identityConfirmed).toBe(true)
    expect(game.moderatorRole).toBe('villager')
    expect(game.goldBabySeats).toEqual([6, 7])
    expect(game.step).toBe('night-resolve')
    expect(game.seerResult).toEqual({ camp: 'wolf', roleId: 'wolf' })

    game.resolveNight()
    expect(game.step).toBe('sheriff-election')
    expect(game.isNight).toBe(true)
    expect(game.settlementWindow?.status).toBe('collecting')
    expect(game.settlementWindow?.pendingDeaths).toEqual([])
    expect(game.identityLifecycle(7, 'upper')).toBe('active')
    expect(game.activeIdentityBySeat(7)).toEqual({ slot: 'upper', roleId: 'villager' })
    expect(game.confirmSheriffSignup([1])).toBe(false)

    expect(electSheriff(game, 7)).toBe(true)
    expect(game.settlementWindow?.status).toBe('awaiting-close')
    expect(game.identityLifecycle(7, 'upper')).toBe('pending-death')
    expect(game.identityLifecycle(7, 'lower')).toBe('dormant')
    expect(game.identityLifecycle(6, 'upper')).toBe('pending-death')
    expect(game.deadIdentityKeys).not.toContain('7:upper')
    expect(game.activeIdentityBySeat(7)).toBeNull()
    expect(game.settlementWindow?.effects[0]?.targetIdentityKeys).toEqual(['7:upper'])

    game.closeSettlementWindow()
    expect(game.step).toBe('sheriff-transfer')
    expect(game.deadIdentityKeys).not.toContain('7:upper')
    expect(game.identityLifecycle(7, 'upper')).toBe('pending-death')
    expect(game.identityLifecycle(7, 'lower')).toBe('dormant')
    expect(game.deadIdentityKeys).toContain('6:upper')
    expect(game.activeIdentityBySeat(6)).toEqual({ slot: 'lower', roleId: 'elder' })
    expect(game.confirmSheriffTransfer(7)).toBe(false)
    expect(game.confirmSheriffTransfer(6)).toBe(true)
    expect(game.deadIdentityKeys).toContain('7:upper')
    expect(game.activeIdentityBySeat(7)).toEqual({ slot: 'lower', roleId: 'villager' })
    expect(game.sheriffSeat).toBe(6)
    expect(game.sheriffIdentityKey).toBe('6:lower')
    expect(game.step).toBe('dawn')
    expect(() => JSON.stringify(game.$state)).not.toThrow()
    wrapper.unmount()
  })

  it('狼刀与毒药锁定同一身份，只死亡一次并保留两个死因和药剂消耗', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()
    completeFirstNightRegistration(game, 7)

    expect(game.selections.wolfTargetIdentityKey).toBe('7:upper')
    expect(game.selections.witchPoisonTargetIdentityKey).toBe('7:upper')
    expect(game.settlementWindow?.effects.map((effect) => effect.targetIdentityKeys)).toEqual([
      ['7:upper'],
      ['7:upper'],
    ])

    game.resolveNight()
    electSheriff(game, 2)

    expect(game.settlementWindow?.pendingDeaths).toEqual([
      expect.objectContaining({
        identityKey: '7:upper',
        causes: ['wolf-attack', 'poison'],
        sourceEffectIds: [
          expect.stringContaining(':wolf-attack'),
          expect.stringContaining(':poison'),
        ],
      }),
    ])
    expect(game.settlementWindow?.deathGroups).toHaveLength(1)
    expect(game.identityLifecycle(7, 'lower')).toBe('dormant')
    expect(
      game.settlementWindow?.effects.find((effect) => effect.type === 'poison')
        ?.resourceConsumptions,
    ).toEqual([{ identityKey: '4:upper', resource: 'poison', amount: 1 }])

    game.closeSettlementWindow()
    expect(game.deadIdentityKeys.filter((key) => key === '7:upper')).toHaveLength(1)
    expect(game.deadIdentityKeys).not.toContain('7:lower')
    expect(game.activeIdentityBySeat(7)?.slot).toBe('lower')
    wrapper.unmount()
  })

  it('撤销会恢复结算窗口、效果队列和 pending-death 状态', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()
    completeFirstNightRegistration(game)

    game.resolveNight()
    electSheriff(game, 2)
    expect(game.settlementWindow?.pendingDeaths).toHaveLength(1)

    expect(game.undo()).toBe(true)
    expect(game.step).toBe('sheriff-election')
    expect(game.settlementWindow?.status).toBe('collecting')
    expect(game.settlementWindow?.pendingDeaths).toEqual([])
    expect(game.settlementWindow?.effects[0]?.status).toBe('queued')
    wrapper.unmount()
  })

  it('限制金宝宝人数并让撤销恢复到标记前状态', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()

    game.beginNight()
    expect(game.step).toBe('gold-babies')
    expect(game.confirmGoldBabies([])).toBe(false)
    expect(game.confirmGoldBabies([1])).toBe(false)
    expect(game.confirmGoldBabies([2, 3, 4])).toBe(false)
    expect(game.confirmGoldBabies([6, 7])).toBe(true)
    expect(game.step).toBe('wolves')
    expect(game.goldBabySeats).toEqual([6, 7])

    expect(game.undo()).toBe(true)
    expect(game.step).toBe('gold-babies')
    expect(game.goldBabyMarkers).toEqual([])
    wrapper.unmount()
  })

  it('生效狼人可以主动空刀，并保留具体行动身份且不创建伤害效果', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()

    game.beginNight()
    game.confirmGoldBabies([6, 7])
    game.registerRole('wolf', ['2:upper', '3:lower'])

    expect(game.confirmWolfTarget(null)).toBe(true)
    expect(game.selections.wolfTargetIdentityKey).toBeNull()
    expect(game.settlementWindow?.effects).toEqual([])
    expect(game.events.at(-1)).toEqual(
      expect.objectContaining({
        type: 'wolf-passed',
        payload: expect.objectContaining({ actorIdentityIds: ['2:upper'] }),
      }),
    )
    wrapper.unmount()
  })

  it('默认禁止同夜双药，解药只阻止已锁定的狼刀身份', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()

    game.beginNight()
    game.confirmGoldBabies([6, 7])
    game.registerRole('wolf', ['2:upper', '3:lower'])
    game.confirmWolfTarget(7)
    game.registerRole('seer', ['3:upper'])
    game.confirmSeerTarget(2)
    game.acknowledgeSeerResult()
    game.registerRole('witch', ['4:upper'])
    game.confirmWitchInfo()

    expect(game.config.variants.witchCanUseBothPotions).toBe(false)
    expect(game.confirmWitchSave(true)).toBe(true)
    expect(game.confirmWitchPoison(6)).toBe(false)
    expect(game.poisonAvailable).toBe(true)
    expect(game.identityResource('4:upper', 'antidote')).toBe(0)
    expect(game.identityResource('4:upper', 'poison')).toBe(1)

    game.resolveNight()
    electSheriff(game, 2)
    expect(game.settlementWindow?.pendingDeaths).toEqual([])
    expect(game.settlementWindow?.effects.map((effect) => effect.status)).toEqual([
      'prevented',
      'resolved',
    ])
    wrapper.unmount()
  })

  it('相同角色的上下牌分别持有资源，下牌在启用前不能借用', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()

    game.adminUpdateIdentity(4, 'upper', 'witch', true)
    game.adminUpdateIdentity(4, 'lower', 'witch', true)
    expect(game.identityResource('4:upper', 'poison')).toBe(1)
    expect(game.identityResource('4:lower', 'poison')).toBe(1)

    expect(game.consumeIdentityResource('4:upper', 'poison')).toBe(true)
    expect(game.identityResource('4:upper', 'poison')).toBe(0)
    expect(game.identityResource('4:lower', 'poison')).toBe(1)
    expect(game.poisonAvailable).toBe(false)

    game.adminUpdateIdentity(4, 'upper', 'witch', false)
    expect(game.activeIdentityBySeat(4)).toEqual({ slot: 'lower', roleId: 'witch' })
    expect(game.poisonAvailable).toBe(true)
    wrapper.unmount()
  })

  it('隐狼始终被查验为好人，并在其它狼身份全部死亡后获得带刀状态', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()

    game.adminUpdateIdentity(2, 'upper', 'hidden_wolf', true)
    game.adminUpdateIdentity(3, 'lower', 'wolf', true)
    expect(game.hasActiveWolf).toBe(false)
    expect(game.confirmSeerTarget(2)).toBe(true)
    expect(game.seerResult).toEqual({ camp: 'good', roleId: null })
    expect(game.events.at(-1)).toEqual(
      expect.objectContaining({
        type: 'seer-inspected',
        payload: expect.objectContaining({ resultCamp: 'good' }),
      }),
    )

    game.adminUpdateIdentity(3, 'lower', 'wolf', false)
    expect(game.hasActiveWolf).toBe(true)
    expect(game.activeWolfSeats).toEqual([2])
    wrapper.unmount()
  })

  it('复盘依据最终登记结果同步显示行动者与目标身份', async () => {
    const { wrapper } = await mountView(DualSummaryView, '/dual/summary', () => {
      const game = useDualGameStore()
      configureDefault(game)
      completeFirstNightRegistration(game)
      game.finishMock()
    })

    expect(wrapper.text()).toContain('2号上牌普狼选择击杀7号上牌平民')
    expect(wrapper.text()).toContain('3号上牌预言家查验了2号上牌普狼，结果为狼人')
    expect(wrapper.text()).toContain('1上帝牌平民')
    expect(wrapper.text()).toContain('上牌平民')
    wrapper.unmount()
  })

  it('上帝固定为1号，可持狼牌、被放逐，并计入好人胜利条件', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()

    game.beginNight()
    game.confirmGoldBabies([6, 7])
    game.registerRole('wolf', ['1:god', '2:upper'])
    game.confirmWolfTarget(7)
    game.registerRole('seer', ['3:upper'])
    game.confirmSeerTarget(2)
    game.acknowledgeSeerResult()
    game.registerRole('witch', ['4:upper'])
    game.confirmWitchInfo()
    game.confirmWitchSave(false)
    game.confirmWitchPoison(null)
    game.registerRole('hunter', ['5:upper'])
    game.confirmHunterCheck()
    game.registerRole('elder', ['6:lower'])
    game.skipInactiveRole('elder')

    expect(game.moderatorRole).toBe('wolf')
    expect(game.activeWolfSeats).toContain(1)

    game.$patch({ step: 'day-vote' })
    exileByVote(game, 2)
    expect(game.result).toBeNull()
    expect(game.identityLifecycle(2, 'upper')).toBe('pending-death')
    game.closeSettlementWindow()

    game.$patch({ step: 'day-vote' })
    exileByVote(game, 1)
    expect(game.currentVictoryCandidate?.winner).toBe('good')
    expect(game.result).toBeNull()
    expect(game.deadIdentityKeys).not.toContain('1:god')
    await nextTick()
    expect(wrapper.text()).toContain('候选胜负')

    await wrapper.get('[data-testid="dual-end-good"]').trigger('click')
    expect(game.deadIdentityKeys).toContain('1:god')
    expect(game.result?.winner).toBe('good')
    wrapper.unmount()
  })
})
