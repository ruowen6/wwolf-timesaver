import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'
import GameView from '@/views/GameView.vue'
import { useGameStore } from '@/stores/game'
import { mountView } from '@/test/viewHarness'

const prepareFirstNight = (game: ReturnType<typeof useGameStore>) => {
  game.createGame()
  game.confirmConfig()
  game.confirmNightIntro()
}

describe('首夜同步登记身份', () => {
  it('狼人第一次睁眼时先要求登记 3 名普通狼人', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareFirstNight(game)
    await nextTick()

    expect(wrapper.text()).toContain('先登记当前睁眼的 3 名普通狼人')
    expect(wrapper.text()).toContain('已选 0 / 3 人')
    expect(wrapper.get('[data-testid="seat-grid"]').classes()).toContain('seat-grid--round')
    expect(wrapper.get('[data-seat="1"]').attributes('style')).toContain('--seat-angle: 0deg')
    expect(wrapper.get('[data-testid="continue-game"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('确认狼人身份后留在同一睁眼环节并立即选择击杀目标', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareFirstNight(game)
    await nextTick()

    for (const seat of [1, 2, 3]) await wrapper.get(`[data-seat="${seat}"]`).trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')

    expect(game.demoStep).toBe('wolves')
    expect(game.assignedSeatsByRole('wolf')).toEqual([1, 2, 3])
    expect(wrapper.text()).toContain('身份已同步，请继续当前角色的行动')
    expect(wrapper.text()).toContain('选择行动目标')
    expect(wrapper.get('[data-seat="1"]').text()).toContain('普通狼人')
    expect(wrapper.get('[data-seat="1"]').attributes('aria-label')).toContain('身份为普通狼人')

    await wrapper.get('[data-seat="7"]').trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    expect(game.demoStep).toBe('seer')
    expect(game.selections.wolfTarget).toBe(7)
    wrapper.unmount()
  })

  it('已经同步身份的座位不能被登记为另一个角色', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareFirstNight(game)
    game.registerNightRole('wolf', [1, 2, 3])
    game.confirmWolfTarget(7)
    await nextTick()

    const seatOne = wrapper.get('[data-seat="1"]')
    expect(seatOne.attributes('disabled')).toBeDefined()
    expect(seatOne.attributes('aria-label')).toContain('普通狼人已登记')
    wrapper.unmount()
  })

  it('最后一个特殊身份登记后自动推断村民并完成状态同步', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareFirstNight(game)
    game.registerNightRole('wolf', [1, 2, 3])
    game.registerNightRole('seer', [4])
    game.registerNightRole('witch', [5])
    game.registerNightRole('hunter', [6])

    expect(game.identityConfirmed).toBe(true)
    expect(game.assignedSeatsByRole('villager')).toEqual([7, 8, 9])
    expect(game.identityComplete).toBe(true)
    expect(() => JSON.stringify(game.$state)).not.toThrow()
    wrapper.unmount()
  })

  it('猎人首次睁眼登记后原地确认技能手势，再进入夜间结算', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareFirstNight(game)
    game.registerNightRole('wolf', [1, 2, 3])
    game.registerNightRole('seer', [4])
    game.registerNightRole('witch', [5])
    game.setDemoStep('hunter-check')
    await nextTick()

    await wrapper.get('[data-seat="6"]').trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    expect(game.demoStep).toBe('hunter-check')
    expect(wrapper.text()).toContain('猎人身份已同步')

    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    expect(game.demoStep).toBe('night-resolve')
    wrapper.unmount()
  })

  it('自定义人数使用对应座位数，并跳过未加入板子的角色环节', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    game.createGame()
    game.updateSetup(6, { wolf: 2, seer: 1, witch: 0, hunter: 0, villager: 3 }, game.config.rules)
    game.confirmConfig()
    game.confirmNightIntro()
    await nextTick()

    expect(wrapper.findAll('[data-seat]')).toHaveLength(6)
    for (const seat of [1, 2]) await wrapper.get(`[data-seat="${seat}"]`).trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    await wrapper.get('[data-seat="6"]').trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    expect(game.demoStep).toBe('seer')

    await wrapper.get('[data-seat="3"]').trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    await wrapper.get('[data-seat="1"]').trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    game.confirmSeerResultSeen()

    expect(game.demoStep).toBe('night-resolve')
    expect(game.identityConfirmed).toBe(true)
    expect(game.assignedSeatsByRole('villager')).toEqual([4, 5, 6])
    wrapper.unmount()
  })
})
