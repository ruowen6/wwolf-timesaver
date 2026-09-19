import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import router from '@/router'
import SummaryView from '@/views/SummaryView.vue'
import { useGameStore } from '@/stores/game'
import { mountView } from '@/test/viewHarness'

const prepareFinishedGame = (game: ReturnType<typeof useGameStore>) => {
  game.createGame()
  game.confirmConfig()
  game.registerNightRole('wolf', [1, 2, 3])
  game.registerNightRole('seer', [4])
  game.registerNightRole('witch', [5])
  game.registerNightRole('hunter', [6])
  game.confirmWolfTarget(7)
  game.confirmSeerTarget(2)
  game.selections.witchSave = false
  game.resolveDemoNight()
  game.confirmDawn()
  game.confirmExile(2)
  game.finishDemo()
}

describe('路由恢复与摘要', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('非法路由状态被安全重定向，未知路由有恢复页面', async () => {
    await router.push('/identity')
    expect(router.currentRoute.value.path).toBe('/')

    await router.push('/game')
    expect(router.currentRoute.value.path).toBe('/')

    const game = useGameStore()
    game.createGame()
    game.confirmConfig()
    await router.push('/identity')
    expect(router.currentRoute.value.path).toBe('/game')

    await router.push('/summary')
    expect(router.currentRoute.value.path).toBe('/game')

    await router.push('/a-route-that-does-not-exist')
    expect(router.currentRoute.value.name).toBe('not-found')
  })

  it('摘要页重新开始演示时只保留配置，不继承旧状态', async () => {
    const { wrapper, router: viewRouter } = await mountView(SummaryView, '/summary', () =>
      prepareFinishedGame(useGameStore()),
    )
    const game = useGameStore()
    await nextTick()

    await wrapper.get('[data-testid="replay-demo"]').trigger('click')
    await flushPromises()

    expect(viewRouter.currentRoute.value.path).toBe('/game')
    expect(game.configConfirmed).toBe(true)
    expect(game.assignments).toEqual({})
    expect(game.deadSeats).toEqual([])
    expect(game.events).toEqual([])
    expect(game.result).toBeNull()
    expect(() => JSON.stringify(game.$state)).not.toThrow()
    wrapper.unmount()
  })

  it('关键事件依据最终身份同步显示行动者、目标与查验结果', async () => {
    const { wrapper } = await mountView(SummaryView, '/summary', () =>
      prepareFinishedGame(useGameStore()),
    )
    await nextTick()

    expect(wrapper.text()).toContain('1、2、3 号普通狼人共同选择袭击 7 号村民')
    expect(wrapper.text()).toContain('4 号预言家查验了 2 号普通狼人，结果为狼人')
    expect(wrapper.text()).toContain('2 号普通狼人被记录为最终放逐玩家')
    wrapper.unmount()
  })
})
