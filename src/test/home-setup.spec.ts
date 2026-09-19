import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import GameModeSelector from '@/components/home/GameModeSelector.vue'
import HomeView from '@/views/HomeView.vue'
import SetupView from '@/views/SetupView.vue'
import { useGameStore } from '@/stores/game'
import { mountView } from '@/test/viewHarness'

describe('创建游戏与配置', () => {
  it('首页可以选择单身份或双身份，并从双身份入口进入独立 Mock', async () => {
    const { wrapper: selector } = await mountView(GameModeSelector, '/', () =>
      useGameStore().setGameMode('single'),
    )
    const game = useGameStore()

    expect(game.mode).toBe('single')
    await selector.get('[data-game-mode="dual"]').trigger('click')

    expect(game.mode).toBe('dual')
    expect(selector.get('[data-game-mode="dual"]').attributes('aria-checked')).toBe('true')
    selector.unmount()

    const { wrapper, router } = await mountView(HomeView, '/', () => {
      useGameStore().setGameMode('dual')
    })
    expect(wrapper.get('[data-testid="create-game"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.text()).toContain('开始双身份 Mock')
    await wrapper.get('[data-testid="create-game"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/dual/setup')

    wrapper.unmount()
  })

  it('首页可以进入创建游戏流程，且没有虚假的继续入口', async () => {
    const { wrapper, router } = await mountView(HomeView, '/', () =>
      useGameStore().setGameMode('single'),
    )

    expect(wrapper.text()).not.toContain('继续游戏')
    await wrapper.get('[data-testid="create-game"]').trigger('click')
    await flushPromises()

    expect(useGameStore().created).toBe(true)
    expect(router.currentRoute.value.path).toBe('/setup')
    wrapper.unmount()
  })

  it('配置确认后直接进入第一夜', async () => {
    const { wrapper, router } = await mountView(SetupView, '/setup')
    const game = useGameStore()
    game.createGame()

    await wrapper.get('[data-testid="confirm-setup"]').trigger('click')
    await nextTick()
    const confirm = document.body.querySelector<HTMLButtonElement>(
      '.confirm-dialog .app-button--primary',
    )
    expect(confirm).not.toBeNull()
    confirm?.click()
    await flushPromises()

    expect(game.configConfirmed).toBe(true)
    expect(router.currentRoute.value.path).toBe('/game')
    wrapper.unmount()
  })

  it('支持 6–15 人快捷选择与直接输入，并自动用村民补齐人数变化', async () => {
    const { wrapper } = await mountView(SetupView, '/setup')

    await wrapper.get('[data-player-count="12"]').trigger('click')
    expect(wrapper.get('[aria-label="直接输入玩家人数"]').element).toHaveProperty('value', '12')
    expect(wrapper.text()).toContain('身份牌 12 / 12')
    expect(wrapper.get('[data-role-card="villager"]').text()).toContain('已加入 6 张')

    await wrapper.get('[aria-label="直接输入玩家人数"]').setValue('15')
    expect(wrapper.text()).toContain('身份牌 15 / 15')
    wrapper.unmount()
  })

  it('角色卡支持点击添加、加减、数量输入、移除和阵营折叠', async () => {
    const { wrapper } = await mountView(SetupView, '/setup')
    const wolfCard = wrapper.get('[data-role-card="wolf"]')

    await wolfCard.get('[aria-label="添加一张普通狼人"]').trigger('click')
    expect(wolfCard.text()).toContain('已加入 4 张')
    expect(wrapper.get('[data-testid="confirm-setup"]').attributes('disabled')).toBeDefined()

    await wolfCard.get('[aria-label="普通狼人数量"] input').setValue('2')
    expect(wolfCard.text()).toContain('已加入 2 张')
    await wolfCard.get('[aria-label="增加一张普通狼人"]').trigger('click')
    expect(wolfCard.text()).toContain('已加入 3 张')

    await wrapper.get('[data-role-card="hunter"] [aria-label="移除全部猎人"]').trigger('click')
    expect(wrapper.get('[data-role-card="hunter"]').text()).toContain('点击卡牌添加')

    const villageGroup = wrapper
      .findAll('details.role-library-group')
      .find((item) => item.text().includes('村民阵营'))!
    expect((villageGroup.element as HTMLDetailsElement).open).toBe(false)
    await villageGroup.get('summary').trigger('click')
    expect((villageGroup.element as HTMLDetailsElement).open).toBe(true)
    wrapper.unmount()
  })

  it('确认时把人数和角色组成写入可序列化的游戏配置', async () => {
    const { wrapper } = await mountView(SetupView, '/setup')
    const game = useGameStore()

    await wrapper.get('[data-player-count="12"]').trigger('click')
    await wrapper.get('[data-testid="confirm-setup"]').trigger('click')
    await nextTick()
    document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--primary')?.click()
    await flushPromises()

    expect(game.config.playerCount).toBe(12)
    expect(game.config.roleCounts.villager).toBe(6)
    expect(() => JSON.stringify(game.$state)).not.toThrow()
    wrapper.unmount()
  })
})
