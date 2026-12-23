import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultDualConfig } from '@/mocks/dualBoard'
import router from '@/router'
import { dualSaveKey, dualSaveVersion, serializeDualSave } from '@/services/dualSaveFile'
import { useDualGameStore } from '@/stores/dualGame'
import { startDualAutosave, useDualSaveStore } from '@/stores/dualSave'
import { useGameStore } from '@/stores/game'
import { castVotes, electSheriff } from '@/test/dualVoteHelper'
import { mountView } from '@/test/viewHarness'
import DualGameView from '@/views/DualGameView.vue'
import DualSetupView from '@/views/DualSetupView.vue'
import HomeView from '@/views/HomeView.vue'

type Game = ReturnType<typeof useDualGameStore>

const startMatch = () => {
  const game = useDualGameStore()
  game.configure({
    ...defaultDualConfig,
    cardCounts: { ...defaultDualConfig.cardCounts },
    variants: {
      ...defaultDualConfig.variants,
      rolePriority: [...defaultDualConfig.variants.rolePriority],
    },
  })
  return game
}

/** Plays the first night up to the vote, so the save holds events, undo steps and a settlement. */
const playToFirstVote = (game: Game) => {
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
  game.resolveNight()
  electSheriff(game, 4)
  game.closeSettlementWindow()
  game.confirmDawn()
  game.confirmDaySpeeches()
  expect(game.step).toBe('day-vote')
}

const plainState = (game: Game) => JSON.parse(JSON.stringify(game.$state)) as unknown

/** Starts over with empty stores, as a page reload does; only localStorage survives. */
let stopAutosave = () => {}
const reloadPage = () => {
  stopAutosave()
  setActivePinia(createPinia())
  stopAutosave = startDualAutosave()
}

const editSave = (edit: (file: { version: number; state: Record<string, unknown> }) => void) => {
  const file = JSON.parse(localStorage.getItem(dualSaveKey)!)
  edit(file)
  localStorage.setItem(dualSaveKey, JSON.stringify(file))
}

describe('双身份本地存档', () => {
  beforeEach(() => {
    localStorage.clear()
    reloadPage()
  })
  afterEach(() => vi.restoreAllMocks())

  it('每一步自动保存；刷新后恢复到同一步，状态和“上一步”历史都一致', async () => {
    const before = startMatch()
    playToFirstVote(before)
    castVotes(before, { 3: 2, 4: 2 })
    await nextTick()
    const expected = plainState(before)

    reloadPage()
    expect(useDualGameStore().configConfirmed).toBe(false)
    expect(useDualSaveStore().resume()).toBe(true)
    const after = useDualGameStore()
    expect(plainState(after)).toEqual(expected)
    expect(useGameStore()).toMatchObject({ mode: 'dual', created: true })

    expect(after.undo()).toBe(true)
    expect(after.step).toBe('day-vote')
    while (after.undo());
    expect(after.step).toBe('night-intro')
    expect(after.identityConfirmed).toBe(false)
  })

  it('投票录到一半刷新，已录入的票还在', async () => {
    stopAutosave()
    const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
      stopAutosave = startDualAutosave()
      playToFirstVote(startMatch())
    })
    await wrapper.get('[data-seat="3"]').trigger('click')
    document.body.querySelector<HTMLButtonElement>('[data-ballot-target="2"]')!.click()
    await nextTick()
    wrapper.unmount()

    reloadPage()
    useDualSaveStore().resume()
    expect(useDualGameStore().dayVoteBallots).toEqual([{ voterSeat: 3, targetSeat: 2 }])
  })

  it('刷新主持页或复盘页会原地恢复，没有存档时才回首页', async () => {
    await router.push('/dual/game')
    expect(router.currentRoute.value.path).toBe('/')

    playToFirstVote(startMatch())
    await nextTick()
    reloadPage()
    await router.push('/dual/game')
    expect(router.currentRoute.value.path).toBe('/dual/game')
    expect(useDualGameStore().step).toBe('day-vote')

    useDualGameStore().endGame('wolf')
    await nextTick()
    await router.push('/')
    reloadPage()
    await router.push('/dual/summary')
    expect(router.currentRoute.value.path).toBe('/dual/summary')
    expect(useDualGameStore().result?.winner).toBe('wolf')
  })

  it.each([
    ['不是 JSON', () => localStorage.setItem(dualSaveKey, '{"version":1,'), 'damaged'],
    ['版本不同', () => editSave((file) => (file.version = dualSaveVersion + 1)), 'incompatible'],
    ['缺少字段', () => editSave((file) => delete file.state.dayVoteRecord), 'incompatible'],
    ['未知步骤', () => editSave((file) => (file.state.step = 'nowhere')), 'damaged'],
    [
      '未知身份',
      () => editSave((file) => (file.state.assignments = { 2: { upper: 'dragon' } })),
      'damaged',
    ],
    ['事件引用越界', () => editSave((file) => (file.state.events = [9999])), 'damaged'],
    [
      '撤销历史损坏',
      () => editSave((file) => ((file.state.history as unknown[])[0] = null)),
      'damaged',
    ],
  ])('坏存档不会载入，也不会报错：%s', async (_name, breakSave, problem) => {
    playToFirstVote(startMatch())
    await nextTick()
    breakSave()
    reloadPage()
    const save = useDualSaveStore()
    expect(save.resume()).toBe(false)
    expect(save.problem).toBe(problem)
    expect(useDualGameStore().configConfirmed).toBe(false)
  })

  it('空间不足时先舍弃较早的撤销步骤；完全写不进时提示保存失败', async () => {
    const game = startMatch()
    for (let count = 0; count < 60; count += 1) game.saveCheckpoint()
    const limit = serializeDualSave(game.$state, new Date().toISOString(), 30).length
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    setItem.mockImplementation((_key, value) => {
      if (value.length > limit) throw new DOMException('full', 'QuotaExceededError')
    })
    const save = useDualSaveStore()
    save.save()
    expect(save.writeStatus).toBe('trimmed')
    expect(JSON.parse(setItem.mock.lastCall![1]).state.history).toHaveLength(20)

    setItem.mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    save.save()
    expect(save.writeStatus).toBe('failed')
  })

  it('同一事件只存一份，长局存档不会随撤销历史成倍增长', () => {
    const game = startMatch()
    playToFirstVote(game)
    const json = serializeDualSave(game.$state, '')
    const naive = JSON.stringify(game.$state)
    const stored = JSON.parse(json) as { events: unknown[] }
    expect(stored.events).toHaveLength(game.events.length)
    expect(json.length).toBeLessThan(naive.length)
  })

  it('首页显示上一局并可继续；重置当前局不会删掉存档', async () => {
    playToFirstVote(startMatch())
    await nextTick()
    reloadPage()
    useDualGameStore().$reset()
    await nextTick()

    const { wrapper, router: viewRouter } = await mountView(HomeView, '/')
    expect(wrapper.get('[data-testid="dual-saved-game"]').text()).toContain('进行到第 1 轮')
    await wrapper.get('[data-testid="dual-resume"]').trigger('click')
    await flushPromises()
    expect(viewRouter.currentRoute.value.path).toBe('/dual/game')
    expect(useDualGameStore().step).toBe('day-vote')
    wrapper.unmount()
  })

  it('删除存档前要确认；坏存档在首页说明原因并可删除', async () => {
    localStorage.setItem(dualSaveKey, 'broken')
    const { wrapper } = await mountView(HomeView, '/')
    expect(wrapper.text()).toContain('存档内容已损坏')
    expect(wrapper.find('[data-testid="dual-resume"]').exists()).toBe(false)

    await wrapper.get('[data-testid="dual-remove-save"]').trigger('click')
    expect(localStorage.getItem(dualSaveKey)).toBe('broken')
    document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--danger')!.click()
    await nextTick()
    expect(localStorage.getItem(dualSaveKey)).toBeNull()
    expect(wrapper.find('[data-testid="dual-saved-game"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('有未结束的上一局时，开新局前会提醒存档将被覆盖', async () => {
    startMatch()
    await nextTick()
    const { wrapper } = await mountView(DualSetupView, '/dual/setup')
    await wrapper.get('[data-testid="confirm-dual-setup"]').trigger('click')
    await nextTick()
    expect(document.body.querySelector('.confirm-dialog')?.textContent).toContain(
      '它的存档会被覆盖',
    )
    wrapper.unmount()
  })
})
