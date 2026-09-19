import { flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'
import { mountView } from '@/test/viewHarness'
import DualGameView from '@/views/DualGameView.vue'
import DualSetupView from '@/views/DualSetupView.vue'
import DualSummaryView from '@/views/DualSummaryView.vue'

const configureDefault = (game: ReturnType<typeof useDualGameStore>) => {
  game.configure({
    ...defaultDualConfig,
    roleCounts: { ...defaultDualConfig.roleCounts },
    rules: {
      ...defaultDualConfig.rules,
      rolePriority: [...defaultDualConfig.rules.rolePriority],
    },
  })
}

const completeFirstNightRegistration = (game: ReturnType<typeof useDualGameStore>) => {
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
  game.confirmWitchPoison(null)
  game.registerRole('hunter', ['5:upper'])
  game.confirmHunterCheck()
  game.registerRole('elder', ['6:lower'])
  game.skipInactiveRole('elder')
}

describe('双身份游戏 Mock', () => {
  it('配置页沿用单身份结构并直接进入第一夜', async () => {
    const { wrapper, router } = await mountView(DualSetupView, '/dual/setup')

    expect(wrapper.find('.board-feature').exists()).toBe(true)
    expect(wrapper.find('.role-library').exists()).toBe(true)
    expect(wrapper.text()).toContain('角色第一次睁眼时同步登记上下牌')
    expect(wrapper.get('[data-dual-role-card="wolf"] img').attributes('src')).toBeTruthy()

    await wrapper.get('[data-testid="confirm-dual-setup"]').trigger('click')
    await nextTick()
    document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--primary')?.click()
    await flushPromises()

    expect(useDualGameStore().configConfirmed).toBe(true)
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
    expect(wrapper.text()).toContain('狼人身份已同步，请继续当前角色环节')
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

  it('状态模型完成首夜登记、结算和生效牌切换', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () =>
      configureDefault(useDualGameStore()),
    )
    const game = useDualGameStore()
    completeFirstNightRegistration(game)

    expect(game.identityConfirmed).toBe(true)
    expect(game.moderatorRole).toBe('villager')
    expect(game.goldBabySeats).toEqual([6, 7])
    expect(game.step).toBe('night-resolve')
    expect(game.seerResult).toEqual({ camp: 'wolf', roleId: 'wolf' })

    game.resolveNight()
    expect(game.deadIdentityKeys).toContain('7:upper')
    expect(game.activeIdentityBySeat(7)).toEqual({ slot: 'lower', roleId: 'villager' })
    expect(() => JSON.stringify(game.$state)).not.toThrow()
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

  it('复盘依据最终登记结果同步显示行动者与目标身份', async () => {
    const { wrapper } = await mountView(DualSummaryView, '/dual/summary', () => {
      const game = useDualGameStore()
      configureDefault(game)
      completeFirstNightRegistration(game)
      game.finishMock()
    })

    expect(wrapper.text()).toContain('2号上牌狼人选择击杀7号上牌平民')
    expect(wrapper.text()).toContain('3号上牌预言家查验了2号上牌狼人，结果为狼人')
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
    game.confirmExile(2)
    expect(game.result).toBeNull()

    game.$patch({ step: 'day-vote' })
    game.confirmExile(1)
    expect(game.deadIdentityKeys).toContain('1:god')
    expect(game.result?.winner).toBe('good')
    wrapper.unmount()
  })
})
