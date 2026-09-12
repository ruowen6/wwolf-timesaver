import { nextTick } from 'vue'
import { describe, expect, it } from 'vitest'
import GameView from '@/views/GameView.vue'
import { useGameStore } from '@/stores/game'
import { mountView } from '@/test/viewHarness'

const prepareGame = (game: ReturnType<typeof useGameStore>) => {
  game.createGame()
  game.confirmConfig()
  game.registerNightRole('wolf', [1, 2, 3])
  game.registerNightRole('seer', [4])
  game.registerNightRole('witch', [5])
  game.registerNightRole('hunter', [6])
}

describe('Mock 主持流程', () => {
  it('必需目标未选择时不能推进，并说明缺少什么', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareGame(game)
    game.setDemoStep('wolves')
    await nextTick()

    expect(wrapper.get('[data-testid="continue-game"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('需要选择 1 人')
    expect(game.demoStep).toBe('wolves')
    wrapper.unmount()
  })

  it('玩家死亡时不能被选为普通目标', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareGame(game)
    game.deadSeats = [2]
    game.setDemoStep('day-exile')
    await nextTick()

    const deadSeat = wrapper.get('[data-seat="2"]')
    expect(deadSeat.attributes('disabled')).toBeDefined()
    expect(deadSeat.attributes('aria-label')).toContain('已离场')
    wrapper.unmount()
  })

  it('查验结果在遮罩时不进入 DOM，失去焦点后会重新遮罩', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareGame(game)
    game.selections.seerTarget = 2
    game.setDemoStep('seer-result')
    await nextTick()

    expect(wrapper.find('[data-sensitive="seer-result"]').exists()).toBe(false)
    await wrapper.get('[aria-label="查看查验结果"]').trigger('click')
    expect(wrapper.find('[data-sensitive="seer-result"]').exists()).toBe(true)
    window.dispatchEvent(new Event('blur'))
    await nextTick()
    expect(wrapper.find('[data-sensitive="seer-result"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('完成模拟夜间后进入天亮', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareGame(game)
    game.selections.wolfTarget = 7
    game.selections.witchSave = false
    game.selections.witchPoison = false
    game.setDemoStep('night-resolve')
    await nextTick()

    await wrapper.get('[data-testid="continue-game"]').trigger('click')
    expect(game.demoStep).toBe('dawn')
    expect(game.deadSeats).toContain(7)
    expect(wrapper.text()).toContain('天亮了，请睁眼')
    wrapper.unmount()
  })

  it('白天录入最终放逐后可以进入下一阶段', async () => {
    const { wrapper } = await mountView(GameView, '/game')
    const game = useGameStore()
    prepareGame(game)
    game.deadSeats = [7]
    game.setDemoStep('day-exile')
    await nextTick()

    await wrapper.get('[data-seat="2"]').trigger('click')
    await wrapper.get('[data-testid="continue-game"]').trigger('click')

    expect(game.demoStep).toBe('day-result')
    expect(game.deadSeats).toContain(2)
    expect(wrapper.text()).toContain('放逐结果已确认')
    wrapper.unmount()
  })
})
