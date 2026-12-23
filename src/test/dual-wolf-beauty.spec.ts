import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import type { DualMatchVariants } from '@/domain/dualGame'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { dualSaveKey } from '@/services/dualSaveFile'
import { useDualGameStore } from '@/stores/dualGame'
import { startDualAutosave, useDualSaveStore } from '@/stores/dualSave'
import type { Game } from '@/test/dualFixedBoard'
import { playNight, readyFixed } from '@/test/dualFixedBoard'
import { exileByVote } from '@/test/dualVoteHelper'
import { mountView } from '@/test/viewHarness'
import DualGameView from '@/views/DualGameView.vue'
import DualSetupView from '@/views/DualSetupView.vue'

type NightPlan = Parameters<typeof playNight>[1]

/** 固定板第二夜开始前，2 号上牌改成狼美人（下牌乌鸦）；7 号是隐狼/长老，5 号是猎人/守墓人。 */
const withBeauty = (variants: Partial<DualMatchVariants> = {}) => {
  const game = readyFixed({ variants })
  game.adminUpdateIdentity(2, 'upper', 'wolf_beauty', true)
  return game
}

const night = (game: Game, plan: NightPlan) => {
  playNight(game, plan)
  game.resolveNight()
}

const toVote = (game: Game) => {
  game.closeSettlementWindow()
  game.confirmDawn()
  if (game.step === 'day-speech') game.confirmDaySpeeches()
}

const pending = (game: Game) =>
  game.settlementWindow!.pendingDeaths.map(({ identityKey, causes }) => [identityKey, ...causes])

const linked = (game: Game) => game.events.filter(({ type }) => type === 'wolf-beauty-linked')

/** 无人出局，走到下一夜开始前。 */
const quietDay = (game: Game) => {
  toVote(game)
  game.submitDayVote(game.dayVoteVoterSeats.map((voterSeat) => ({ voterSeat, targetSeat: null })))
  game.confirmVoteResult()
  game.beginNextRound()
}

describe('狼美人魅惑带走哪张牌', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('可以魅惑狼队友；她白天死亡时带走队友当时生效的上牌，下牌不受影响', () => {
    const game = withBeauty()
    night(game, { charm: 7 })
    toVote(game)
    expect(exileByVote(game, 2)).toBe(true)
    expect(pending(game)).toEqual([
      ['2:upper', 'exile'],
      ['7:upper', 'charm'],
    ])
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.activeIdentityBySeat(7)).toEqual({ slot: 'lower', roleId: 'elder' })
  })

  it('被魅惑的上牌当夜已死、下牌已启用时，她白天死亡带走下牌', () => {
    const game = withBeauty()
    night(game, { charm: 7, wolf: 7 })
    toVote(game)
    expect(game.activeIdentityBySeat(7)?.slot).toBe('lower')
    expect(exileByVote(game, 2)).toBe(true)
    expect(pending(game)).toEqual([
      ['2:upper', 'exile'],
      ['7:lower', 'charm'],
    ])
    expect(linked(game).at(-1)).toMatchObject({
      payload: { targetIdentityId: '7:lower', status: 'queued' },
    })
  })

  it('两人同一夜死亡时下牌还没启用，只死上牌', () => {
    const game = withBeauty()
    night(game, { charm: 7, wolf: 7, poison: 2 })
    while (game.settlementWindow?.status === 'candidate-decision') game.continueSettlement()
    expect(pending(game).map(([key]) => key)).toEqual(['7:upper', '2:upper'])
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.activeIdentityBySeat(7)?.slot).toBe('lower')
    expect(game.activeIdentityBySeat(2)?.slot).toBe('lower')
  })

  it('被魅惑的猎人夜里被刀，天亮开枪打死她时，猎人的下牌还没启用，不会被带走', () => {
    const game = withBeauty()
    night(game, { charm: 5, wolf: 5 })
    game.closeSettlementWindow()
    game.confirmDawn()
    expect(game.step).toBe('death-shot')
    expect(game.confirmDeathShot(2)).toBe(true)
    expect(pending(game)).toEqual([['2:upper', 'shot']])
    expect(linked(game).at(-1)).toMatchObject({
      payload: { targetIdentityId: '5:upper', status: 'unavailable' },
    })
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.activeIdentityBySeat(5)?.slot).toBe('lower')
  })

  it('天亮时猎人打死她，另一名夜里死了上牌的被魅惑者，下牌已启用，会被带走', () => {
    const game = withBeauty()
    night(game, { charm: 7, wolf: 5, poison: 7 })
    game.closeSettlementWindow()
    game.confirmDawn()
    expect(game.confirmDeathShot(2)).toBe(true)
    expect(pending(game)).toEqual([
      ['2:upper', 'shot'],
      ['7:lower', 'charm'],
    ])
  })

  it('接替的下牌是老流氓时同样免疫', () => {
    const game = withBeauty()
    game.adminUpdateIdentity(7, 'lower', 'old_rogue', true)
    night(game, { charm: 7, wolf: 7 })
    toVote(game)
    expect(exileByVote(game, 2)).toBe(true)
    expect(pending(game)).toEqual([['2:upper', 'exile']])
    expect(linked(game).at(-1)).toMatchObject({ payload: { status: 'immune' } })
  })

  it('魅惑自己等于空魅：不带走自己的下牌', () => {
    const game = withBeauty()
    night(game, { charm: 2 })
    toVote(game)
    expect(exileByVote(game, 2)).toBe(true)
    expect(pending(game)).toEqual([['2:upper', 'exile']])
    expect(linked(game).at(-1)).toMatchObject({ payload: { status: 'self' } })
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.activeIdentityBySeat(2)).toEqual({ slot: 'lower', roleId: 'crow' })
  })

  it('空魅时死亡不带走任何人', () => {
    const game = withBeauty()
    night(game, { charm: null })
    toVote(game)
    expect(exileByVote(game, 2)).toBe(true)
    expect(pending(game)).toEqual([['2:upper', 'exile']])
  })
})

describe('被狼美人带走的枪牌能否开枪', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('默认不能', () => {
    expect(defaultDualConfig.variants.charmDeathAllowsShot).toBe(false)
    const game = withBeauty()
    night(game, { charm: 5 })
    toVote(game)
    expect(exileByVote(game, 2)).toBe(true)
    expect(pending(game).at(-1)).toEqual(['5:upper', 'charm'])
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.step).toBe('day-result')
  })

  it('设为可以时，白天被带走的猎人当场开枪', () => {
    const game = withBeauty({ charmDeathAllowsShot: true })
    night(game, { charm: 5 })
    toVote(game)
    expect(exileByVote(game, 2)).toBe(true)
    expect(game.closeSettlementWindow()).toBe(false)
    expect(game.step).toBe('death-shot')
    expect(game.currentDeathShotIdentityKey).toBe('5:upper')
    expect(game.confirmDeathShot(4)).toBe(true)
    expect(pending(game).map(([key]) => key)).toEqual(['2:upper', '5:upper', '4:upper'])
  })

  it('设为可以时，夜里被带走的狼王等到天亮再开枪', () => {
    const game = withBeauty({ charmDeathAllowsShot: true })
    game.adminUpdateIdentity(7, 'upper', 'wolf_king', true)
    night(game, { charm: 7, poison: 2 })
    expect(pending(game)).toEqual([
      ['2:upper', 'poison'],
      ['7:upper', 'charm'],
    ])
    game.closeSettlementWindow()
    game.confirmDawn()
    expect(game.step).toBe('death-shot')
    expect(game.currentDeathShotIdentityKey).toBe('7:upper')
  })

  it('设为可以时，同一夜又中毒的猎人仍不能开枪', () => {
    const game = withBeauty({ charmDeathAllowsShot: true })
    night(game, { charm: 5, wolf: 2, poison: 5 })
    game.closeSettlementWindow()
    game.confirmDawn()
    expect(game.step).toBe('day-speech')
  })
})

describe('连续两夜魅惑同一玩家，以及配置与存档', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('默认可以', () => {
    expect(defaultDualConfig.variants.wolfBeautyMayRepeatCharm).toBe(true)
    const game = withBeauty()
    night(game, { charm: 4 })
    quietDay(game)
    playNight(game, {}, 'wolf-beauty-charm')
    expect(game.confirmWolfBeautyCharm(4)).toBe(true)
  })

  it('设为不能时按玩家判断，换了下牌也不行；中间空魅一夜后可以再选', () => {
    const game = withBeauty({ wolfBeautyMayRepeatCharm: false })
    night(game, { charm: 7, wolf: 7 })
    quietDay(game)
    playNight(game, {}, 'wolf-beauty-charm')
    expect(game.activeIdentityBySeat(7)?.slot).toBe('lower')
    expect(game.confirmWolfBeautyCharm(7)).toBe(false)
    expect(game.step).toBe('wolf-beauty-charm')
    night(game, { charm: null })
    quietDay(game)
    playNight(game, {}, 'wolf-beauty-charm')
    expect(game.confirmWolfBeautyCharm(7)).toBe(true)
  })

  it('主持页拦住重复目标并说明原因', async () => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () => {
      const game = withBeauty({ wolfBeautyMayRepeatCharm: false })
      night(game, { charm: 4 })
      quietDay(game)
      playNight(game, {}, 'wolf-beauty-charm')
      return game
    })
    expect(wrapper.text()).toContain('本局不能连续两夜魅惑同一玩家')
    await wrapper.get('[data-seat="4"]').trigger('click')
    await wrapper.get('[data-testid="dual-continue"]').trigger('click')
    expect(wrapper.text()).toContain('本局设置为狼美人不能连续两夜魅惑同一玩家')
    expect(useDualGameStore().step).toBe('wolf-beauty-charm')
    wrapper.unmount()
  })

  it('配置页两项默认值正确，都可以改', async () => {
    const { wrapper } = await mountView(DualSetupView, '/dual/setup')
    expect(wrapper.get('[data-testid="charm-repeat-allowed"]').classes()).toContain('active')
    expect(wrapper.get('[data-testid="charm-shot-forbidden"]').classes()).toContain('active')
    await wrapper.get('[data-testid="charm-repeat-forbidden"]').trigger('click')
    await wrapper.get('[data-testid="charm-shot-allowed"]').trigger('click')
    await wrapper.get('[data-testid="confirm-dual-setup"]').trigger('click')
    document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--primary')!.click()
    await flushPromises()
    expect(useDualGameStore().config.variants).toMatchObject({
      wolfBeautyMayRepeatCharm: false,
      charmDeathAllowsShot: true,
    })
    wrapper.unmount()
  })

  it('版本 3 的旧存档没有狼美人的两项配置，恢复后用默认值', async () => {
    startDualAutosave()
    withBeauty()
    await nextTick()
    const file = JSON.parse(localStorage.getItem(dualSaveKey)!)
    file.version = 3
    delete file.state.config.variants.wolfBeautyMayRepeatCharm
    delete file.state.config.variants.charmDeathAllowsShot
    localStorage.setItem(dualSaveKey, JSON.stringify(file))
    setActivePinia(createPinia())
    expect(useDualSaveStore().resume()).toBe(true)
    expect(useDualGameStore().config.variants).toMatchObject({
      wolfBeautyMayRepeatCharm: true,
      charmDeathAllowsShot: false,
    })
  })
})
