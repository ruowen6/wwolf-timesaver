import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import HomeView from '@/views/HomeView.vue'
import SetupView from '@/views/SetupView.vue'
import { useGameStore } from '@/stores/game'
import { mountView } from '@/test/viewHarness'

describe('创建游戏与配置', () => {
  it('首页可以进入创建游戏流程，且没有虚假的继续入口', async () => {
    const { wrapper, router } = await mountView(HomeView)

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
})
