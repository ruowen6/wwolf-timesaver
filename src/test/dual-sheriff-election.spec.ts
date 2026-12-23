import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import type { DualMatchVariants } from '@/domain/dualGame'
import { renderGameEvent } from '@/i18n'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { dualSaveKey } from '@/services/dualSaveFile'
import { useDualGameStore } from '@/stores/dualGame'
import { startDualAutosave, useDualSaveStore } from '@/stores/dualSave'
import { mountView } from '@/test/viewHarness'
import DualGameView from '@/views/DualGameView.vue'
import DualSetupView from '@/views/DualSetupView.vue'

type Game = ReturnType<typeof useDualGameStore>

/** 首夜狼刀 7 号，停在“夜间行动已收齐”。 */
const playFirstNight = (variants: Partial<DualMatchVariants> = {}) => {
  const game = useDualGameStore()
  game.configure({
    ...defaultDualConfig,
    cardCounts: { ...defaultDualConfig.cardCounts },
    variants: { ...defaultDualConfig.variants, ...variants },
  })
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
  expect(game.step).toBe('night-resolve')
  return game
}

const startElection = (variants: Partial<DualMatchVariants> = {}) => {
  const game = playFirstNight(variants)
  expect(game.resolveNight()).toBe(true)
  expect(game.step).toBe('sheriff-election')
  expect(game.sheriffElection.stage).toBe('signup')
  return game
}

/** 记录一轮完整投票；没有列出的玩家弃票。 */
const vote = (game: Game, votes: Record<number, number> = {}) =>
  game.submitSheriffVote(
    game.sheriffVoterSeats.map((voterSeat) => ({
      voterSeat,
      targetSeat: votes[voterSeat] ?? null,
    })),
  )

const startVote = (candidates: number[], withdrawn: number[] = []) => {
  const game = startElection()
  game.confirmSheriffSignup(candidates)
  if (withdrawn.length) expect(game.withdrawSheriffCandidates(withdrawn)).toBe(true)
  game.confirmSheriffSpeeches()
  expect(game.sheriffElection.stage).toBe('vote')
  return game
}

/** 2、3、4 号上警，4 号退水，2、3 号各得 1 票，进入 PK。 */
const startPk = () => {
  const game = startVote([2, 3, 4], [4])
  expect(vote(game, { 5: 2, 6: 3 })).toBe(true)
  expect(game.sheriffElection.outcome).toEqual({ decision: 'pk', seats: [2, 3] })
  expect(game.confirmSheriffResult()).toBe(true)
  return game
}

const expectNoSheriff = (game: Game, reason: string) => {
  expect(game.sheriffElection.outcome).toEqual({ decision: 'lost', reason })
  expect(game.confirmSheriffResult()).toBe(true)
  expect(game.sheriffSeat).toBeNull()
  expect(game.sheriffIdentityKey).toBeNull()
  expect(game.sheriffElectionCompleted).toBe(true)
  expect(game.step).toBe('night-resolve')
}

const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown
const omit = (value: object, ...keys: string[]) =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))

describe('警长竞选规则', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('在首夜行动收齐后、夜间结算前进行；将死的牌也能当选，当选后才结算', () => {
    const game = startElection()
    expect(game.settlementWindow?.status).toBe('collecting')
    expect(game.nightDeaths).toEqual([])
    expect(game.identityLifecycle(7, 'upper')).toBe('active')

    game.confirmSheriffSignup([2, 7])
    game.confirmSheriffSpeeches()
    vote(game, { 3: 7, 4: 7 })
    expect(game.settlementWindow?.pendingDeaths).toEqual([])
    game.confirmSheriffResult()

    expect(game.sheriffIdentityKey).toBe('7:upper')
    expect(game.identityLifecycle(7, 'upper')).toBe('pending-death')
    game.closeSettlementWindow()
    expect(game.step).toBe('sheriff-transfer')
  })

  it('1 号上帝不能参选、不能投票', () => {
    const game = startElection()
    expect(game.confirmSheriffSignup([1])).toBe(false)
    expect(game.confirmSheriffSignup([1, 2])).toBe(false)
    game.confirmSheriffSignup([2, 3])
    game.confirmSheriffSpeeches()
    expect(game.sheriffVoterSeats).toEqual([4, 5, 6, 7])
    const ballots = game.sheriffVoterSeats.map((voterSeat) => ({ voterSeat, targetSeat: 2 }))
    expect(game.submitSheriffVote([...ballots, { voterSeat: 1, targetSeat: 2 }])).toBe(false)
    expect(game.submitSheriffVote([{ voterSeat: 4, targetSeat: 1 }, ...ballots.slice(1)])).toBe(
      false,
    )
    expect(game.submitSheriffVote(ballots)).toBe(true)
  })

  it('首轮只有一开始就没上警的人能投；竞选中的和退水的都没有票', () => {
    const game = startVote([2, 3, 4], [4])
    expect(game.sheriffCandidateSeats).toEqual([2, 3])
    expect(game.sheriffVoterSeats).toEqual([5, 6, 7])

    const ballots = [5, 6, 7].map((voterSeat) => ({ voterSeat, targetSeat: 2 }))
    expect(game.submitSheriffVote([...ballots, { voterSeat: 4, targetSeat: 2 }])).toBe(false)
    expect(game.submitSheriffVote([...ballots, { voterSeat: 3, targetSeat: 2 }])).toBe(false)
    expect(game.submitSheriffVote(ballots.map((item) => ({ ...item, targetSeat: 4 })))).toBe(false)
    expect(game.submitSheriffVote(ballots.slice(1))).toBe(false)
    expect(game.submitSheriffVote([ballots[0]!, ballots[0]!, ballots[1]!])).toBe(false)
    expect(game.sheriffElection.stage).toBe('vote')
    expect(game.submitSheriffVote(ballots)).toBe(true)
  })

  it('得票最多者当选；每人 1 票，乌鸦加票不计入竞选', () => {
    const game = startVote([2, 3])
    game.$patch({ crowMarkedSeat: 3, crowMarkedRound: 1 })
    vote(game, { 4: 2, 5: 2, 6: 3 })
    expect(game.sheriffElection.voteCount).toMatchObject({
      totals: [
        { targetSeat: 2, votes: 2, voterSeats: [4, 5], sheriffVoterSeat: null, crowBonus: 0 },
        { targetSeat: 3, votes: 1, voterSeats: [6], sheriffVoterSeat: null, crowBonus: 0 },
      ],
      abstainedSeats: [7],
    })
    game.confirmSheriffResult()
    expect(game.sheriffSeat).toBe(2)
    expect(game.sheriffIdentityKey).toBe('2:upper')
  })

  it('投票开始后不能再退水', () => {
    const game = startVote([2, 3, 4])
    expect(game.withdrawSheriffCandidates([2])).toBe(false)
    vote(game, { 5: 2 })
    expect(game.withdrawSheriffCandidates([2])).toBe(false)
  })

  it('平票进入 PK：台上的人不能退水、不能投票，其她玩家都能投，退水的恢复投票权', () => {
    const game = startElection()
    game.confirmSheriffSignup([2, 3, 4, 5])
    game.withdrawSheriffCandidates([4])
    game.confirmSheriffSpeeches()
    vote(game, { 6: 2, 7: 3 })
    game.confirmSheriffResult()

    expect(game.sheriffElection).toMatchObject({ stage: 'speeches', pkSeats: [2, 3], ballots: [] })
    expect(game.sheriffCandidateSeats).toEqual([2, 3])
    expect(game.withdrawSheriffCandidates([2])).toBe(false)
    game.confirmSheriffSpeeches()
    // 4 号退水，5 号竞选但没有进 PK。
    expect(game.sheriffVoterSeats).toEqual([4, 5, 6, 7])
    expect(vote(game, { 4: 5 })).toBe(false)
    expect(vote(game, { 4: 3, 5: 3, 6: 2 })).toBe(true)
    expect(game.sheriffElection.voteCount?.stage).toBe('pk')
    game.confirmSheriffResult()
    expect(game.sheriffSeat).toBe(3)
  })

  it('PK 再次平票则警徽流失', () => {
    const game = startPk()
    game.confirmSheriffSpeeches()
    vote(game, { 4: 2, 5: 3 })
    expectNoSheriff(game, 'tied-again')
  })

  it('全员弃票没有警长，首轮不进 PK，PK 重投时也一样', () => {
    const first = startVote([2, 3])
    vote(first)
    expectNoSheriff(first, 'all-abstained')

    setActivePinia(createPinia())
    const pk = startPk()
    pk.confirmSheriffSpeeches()
    vote(pk)
    expectNoSheriff(pk, 'all-abstained')
  })

  it('只有一人上警，或退水到只剩一人时，自动当选', () => {
    const alone = startElection()
    alone.confirmSheriffSignup([5])
    expect(alone.sheriffElection.outcome).toMatchObject({ reason: 'unopposed', seat: 5 })
    alone.confirmSheriffResult()
    expect(alone.sheriffSeat).toBe(5)

    setActivePinia(createPinia())
    const last = startElection()
    last.confirmSheriffSignup([2, 3, 4])
    last.withdrawSheriffCandidates([2])
    expect(last.sheriffElection.stage).toBe('speeches')
    expect(last.withdrawSheriffCandidates([2])).toBe(false)
    last.withdrawSheriffCandidates([4])
    expect(last.sheriffElection.outcome).toMatchObject({ reason: 'unopposed', seat: 3 })
    last.confirmSheriffResult()
    expect(last.sheriffSeat).toBe(3)
  })

  it('没人上警，或剩下的人同时退水，则没有警长', () => {
    const nobody = startElection()
    nobody.confirmSheriffSignup([])
    expectNoSheriff(nobody, 'nobody-ran')

    setActivePinia(createPinia())
    const allLeft = startElection()
    allLeft.confirmSheriffSignup([2, 3])
    allLeft.withdrawSheriffCandidates([2, 3])
    expectNoSheriff(allLeft, 'nobody-ran')
  })

  it('全部上警且保留发言：照常发言，结束后没有警长；退水到只剩一人仍自动当选', () => {
    const game = startElection()
    game.confirmSheriffSignup([2, 3, 4, 5, 6, 7])
    expect(game.sheriffElection.stage).toBe('speeches')
    game.withdrawSheriffCandidates([2])
    expect(game.sheriffElection.stage).toBe('speeches')
    game.confirmSheriffSpeeches()
    expectNoSheriff(game, 'nobody-can-vote')

    setActivePinia(createPinia())
    const last = startElection()
    last.confirmSheriffSignup([2, 3, 4, 5, 6, 7])
    last.withdrawSheriffCandidates([2, 3, 4, 5, 6])
    expect(last.sheriffElection.outcome).toMatchObject({ reason: 'unopposed', seat: 7 })
  })

  it('全部上警且不保留发言：直接没有警长', () => {
    const game = startElection({ sheriffSpeechesWhenAllRun: false })
    game.confirmSheriffSignup([2, 3, 4, 5, 6, 7])
    expectNoSheriff(game, 'nobody-can-vote')

    // 有人没上警时，这项配置不影响正常发言。
    setActivePinia(createPinia())
    const usual = startElection({ sheriffSpeechesWhenAllRun: false })
    usual.confirmSheriffSignup([2, 3, 4, 5, 6])
    expect(usual.sheriffElection.stage).toBe('speeches')
  })

  it('本局没有警长竞选时，直接结算夜间', () => {
    const game = playFirstNight({ sheriffElection: false })
    game.resolveNight()
    expect(game.step).toBe('night-resolve')
    expect(game.settlementWindow?.status).toBe('awaiting-close')
    game.closeSettlementWindow()
    expect(game.step).toBe('dawn')
    expect(game.sheriffSeat).toBeNull()
    expect(game.events.some((event) => event.type.startsWith('sheriff-'))).toBe(false)
  })

  it('为自爆留出余地：竞选被夜晚打断后，下一次夜间收齐会回到原来的阶段', () => {
    const game = startElection()
    game.confirmSheriffSignup([2, 3, 4])
    game.withdrawSheriffCandidates([4])
    const election = plain(game.sheriffElection)
    game.$patch({ round: 2, step: 'night-resolve' })
    game.resolveNight()
    expect(game.step).toBe('sheriff-election')
    expect(plain(game.sheriffElection)).toEqual(election)
  })

  it('Super Admin 在竞选中判死：彻底出局的人不再参选；当选后被判死的要移交警徽', () => {
    const removed = startElection()
    removed.confirmSheriffSignup([2, 3])
    removed.adminUpdateIdentity(2, 'upper', 'wolf', false)
    expect(removed.sheriffCandidateSeats).toEqual([2, 3])
    removed.adminUpdateIdentity(2, 'lower', 'villager', false)
    removed.confirmSheriffSpeeches()
    expect(removed.sheriffElection.outcome).toMatchObject({ reason: 'unopposed', seat: 3 })

    setActivePinia(createPinia())
    const elected = startVote([2, 3])
    vote(elected, { 4: 2 })
    elected.adminUpdateIdentity(2, 'upper', 'wolf', false)
    elected.confirmSheriffResult()
    expect(elected.sheriffIdentityKey).toBe('2:upper')
    elected.closeSettlementWindow()
    expect(elected.step).toBe('sheriff-transfer')
    expect(elected.confirmSheriffTransfer(2)).toBe(false)
    expect(elected.confirmSheriffTransfer(3)).toBe(true)
  })

  it('上警、退水、逐票和结果都写进复盘，中英文都能显示', () => {
    const game = startPk()
    game.confirmSheriffSpeeches()
    vote(game, { 4: 3, 5: 3, 6: 2 })
    game.confirmSheriffResult()

    const render = (locale: 'zh-CN' | 'en') =>
      game.events
        .filter((event) => event.type.startsWith('sheriff-'))
        .map(
          (event) =>
            renderGameEvent(event, locale, {
              identityLabel: (id) => id,
              formatList: (items) => items.join('、'),
            }).detail,
        )
    expect(render('zh-CN')).toEqual([
      '上警：2:upper、3:upper、4:upper。',
      '4:upper退水。',
      '第一次投票：2:upper 1 票（5号）；3:upper 1 票（6号）；弃票：7。2 号、3 号各 1 票平票，进入 PK。',
      'PK 重投：3:upper 2 票（4号、5号）；2:upper 1 票（6号）；弃票：7。3 号 2 票，当选警长。',
      '3:upper得票最多，当选警长。',
    ])
    for (const detail of render('en')) expect(detail).not.toMatch(/[\u3400-\u9fff]|\{\w+\}/u)
  })
})

/** 从上警走到 PK 当选，经过竞选的每一个阶段。 */
const fullElection: Array<(game: Game) => boolean> = [
  (game) => game.confirmSheriffSignup([2, 3, 4]),
  (game) => game.withdrawSheriffCandidates([4]),
  (game) => game.confirmSheriffSpeeches(),
  (game) => vote(game, { 5: 2, 6: 3 }),
  (game) => game.confirmSheriffResult(),
  (game) => game.confirmSheriffSpeeches(),
  (game) => vote(game, { 4: 3, 5: 3, 6: 2 }),
  (game) => game.confirmSheriffResult(),
]

describe('警长竞选的撤销与刷新恢复', () => {
  let stopAutosave = () => {}
  const reloadPage = () => {
    stopAutosave()
    setActivePinia(createPinia())
    stopAutosave = startDualAutosave()
  }
  beforeEach(() => {
    localStorage.clear()
    reloadPage()
  })

  it('每一步都能刷新恢复，再逐步撤销回到上警前', async () => {
    startElection()
    const before: unknown[] = []
    for (const act of fullElection) {
      const game = useDualGameStore()
      before.push(plain(omit(game.$state, 'history')))
      expect(act(game)).toBe(true)
      await nextTick()
      const expected = plain(game.$state)
      reloadPage()
      expect(useDualSaveStore().resume()).toBe(true)
      expect(plain(useDualGameStore().$state)).toEqual(expected)
    }
    const game = useDualGameStore()
    expect(game.sheriffSeat).toBe(3)

    // 撤销会保留上警名单和已录入的票，方便修改；其余状态与操作前完全一致。
    const withoutDrafts = (value: unknown) => {
      const state = value as { sheriffElection: object }
      return { ...state, sheriffElection: omit(state.sheriffElection, 'enrolledSeats', 'ballots') }
    }
    for (const state of before.reverse()) {
      expect(game.undo()).toBe(true)
      const current = plain(omit(game.$state, 'history'))
      expect(withoutDrafts(current)).toEqual(withoutDrafts(state))
    }
    expect(game.sheriffElection.stage).toBe('signup')
    expect(game.sheriffElection.enrolledSeats).toEqual([2, 3, 4])
    game.undo()
    expect(game.step).toBe('night-resolve')
  })

  it('撤销唱票回到投票时，已录入的票还在，可以只改一票', () => {
    const game = startVote([2, 3])
    vote(game, { 4: 2, 5: 3 })
    game.undo()
    expect(game.sheriffElection.stage).toBe('vote')
    expect(game.sheriffBallots).toHaveLength(4)
    game.submitSheriffVote(
      game.sheriffBallots.map((ballot) =>
        ballot.voterSeat === 5 ? { ...ballot, targetSeat: 2 } : ballot,
      ),
    )
    expect(game.sheriffElection.outcome).toMatchObject({ decision: 'elected', seat: 2 })
  })

  it('上警名单和投票录到一半刷新，已录入的内容还在', async () => {
    startElection().setSheriffSignupDraft([3, 2])
    await nextTick()
    reloadPage()
    useDualSaveStore().resume()
    const game = useDualGameStore()
    expect(game.sheriffElection).toMatchObject({ stage: 'signup', enrolledSeats: [2, 3] })

    game.confirmSheriffSignup([2, 3])
    game.confirmSheriffSpeeches()
    game.setSheriffBallotDraft([{ voterSeat: 4, targetSeat: 2 }])
    await nextTick()
    reloadPage()
    useDualSaveStore().resume()
    expect(useDualGameStore().sheriffBallots).toEqual([{ voterSeat: 4, targetSeat: 2 }])
  })

  /** 把当前存档改回旧版：没有竞选过程，也没有两项新配置。 */
  const downgradeSave = () => {
    const file = JSON.parse(localStorage.getItem(dualSaveKey)!)
    file.version = 1
    delete file.state.config.variants.sheriffElection
    delete file.state.config.variants.sheriffSpeechesWhenAllRun
    for (const state of [file.state, ...file.state.history]) delete state.sheriffElection
    for (const event of file.events) {
      if (event.type === 'sheriff-decided') delete event.payload.reason
    }
    localStorage.setItem(dualSaveKey, JSON.stringify(file))
  }

  it('旧存档停在警长步骤时，恢复后从上警开始新的竞选', async () => {
    startElection()
    await nextTick()
    downgradeSave()
    reloadPage()
    expect(useDualSaveStore().resume()).toBe(true)
    const game = useDualGameStore()
    expect(game.config.variants).toMatchObject({
      sheriffElection: true,
      sheriffSpeechesWhenAllRun: true,
    })
    for (const act of fullElection) expect(act(game)).toBe(true)
    expect(game.sheriffSeat).toBe(3)
    // 恢复出来的各步历史互不影响。
    fullElection.forEach(() => game.undo())
    expect(game.undo()).toBe(true)
    expect(game.sheriffElection.enrolledSeats).toEqual([])
  })

  it('旧存档已经选出警长时，保留警长，也能撤销回竞选', async () => {
    const before = startElection()
    before.confirmSheriffSignup([4])
    before.confirmSheriffResult()
    before.closeSettlementWindow()
    await nextTick()
    downgradeSave()
    reloadPage()
    expect(useDualSaveStore().resume()).toBe(true)
    const game = useDualGameStore()
    expect(game.step).toBe('dawn')
    expect(game.sheriffSeat).toBe(4)
    const decided = game.events.find((event) => event.type === 'sheriff-decided')!
    const context = { identityLabel: (id: string) => id, formatList: String }
    expect(renderGameEvent(decided, 'zh-CN', context).detail).toBe('4:upper当选警长。')
    while (game.step !== 'sheriff-election') expect(game.undo()).toBe(true)
    expect(game.sheriffElection.stage).toBe('signup')
  })
})

describe('警长竞选界面', () => {
  const setup = async (variants: Partial<DualMatchVariants> = {}) => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', () => startElection(variants))
    const button = () => wrapper.get('[data-testid="dual-continue"]')
    const next = async (label: string) => {
      expect(button().text()).toBe(label)
      await button().trigger('click')
    }
    const tap = (seat: number) => wrapper.get(`[data-seat="${seat}"]`).trigger('click')
    /** 投票窗口会自动跳到下一名未投的玩家。 */
    const cast = async (target: number | 'abstain') => {
      document.body
        .querySelector<HTMLButtonElement>(`[data-ballot-target="${target}"]`)!
        .click()
      await nextTick()
    }
    const announcement = () => wrapper.get('[data-testid="dual-sheriff-announcement"]').text()
    return { wrapper, game: useDualGameStore(), button, next, tap, cast, announcement }
  }

  it('从上警、退水、投票、PK 到当选，全程点按完成', async () => {
    const { wrapper, game, button, next, tap, cast, announcement } = await setup()
    expect(wrapper.get('[data-seat="1"]').attributes('disabled')).toBeDefined()
    for (const seat of [2, 3, 4]) await tap(seat)
    await next('确认 3 人上警')

    await tap(4)
    await next('确认 4 号退水')
    expect(wrapper.get('[data-seat="4"]').text()).toContain('已退水')
    await next('发言结束，开始投票')

    expect(wrapper.get('[data-seat="4"]').attributes('disabled')).toBeDefined()
    expect(button().attributes('disabled')).toBeDefined()
    await tap(5)
    await cast(2)
    await cast(3)
    await cast('abstain')
    await next('计票并唱票')
    expect(announcement()).toBe('2 号、3 号各 1 票平票，进入 PK')
    await next('宣布完成，进入 PK 发言')

    expect(wrapper.text()).toContain('2 号、3 号在 PK 台上')
    await next('发言结束，开始重投')
    expect(wrapper.get('[data-seat="2"]').text()).toContain('PK 台')
    await tap(4)
    for (const target of [3, 3, 2, 'abstain'] as const) await cast(target)
    await next('计票并唱票')
    expect(announcement()).toBe('3 号 2 票，当选警长')
    await next('宣布完成，结算昨夜效果')
    expect(game.sheriffSeat).toBe(3)
    expect(game.step).toBe('night-resolve')
    wrapper.unmount()
  })

  it('无人上警、只有一人上警和全部上警时，直接宣布对应结果', async () => {
    const nobody = await setup()
    await nobody.next('确认无人上警')
    expect(nobody.announcement()).toBe('没有人竞选，本局没有警长')
    await nobody.wrapper.get('[data-testid="dual-undo"]').trigger('click')
    await nobody.tap(5)
    await nobody.next('确认 1 人上警')
    expect(nobody.announcement()).toBe('只有 5 号竞选，自动当选警长')
    nobody.wrapper.unmount()

    const everyone = await setup()
    for (const seat of [2, 3, 4, 5, 6, 7]) await everyone.tap(seat)
    await everyone.next('确认 6 人上警')
    await everyone.next('发言结束，宣布没有警长')
    expect(everyone.announcement()).toBe('所有人都上警，没有人能投票，本局没有警长')
    everyone.wrapper.unmount()
  })

  it('开局配置默认有竞选并保留发言，两项都能改', async () => {
    const { wrapper } = await mountView(DualSetupView, '/dual/setup')
    expect(wrapper.get('[data-testid="sheriff-election-on"]').classes()).toContain('active')
    expect(wrapper.get('[data-testid="sheriff-all-run-speeches"]').classes()).toContain('active')
    await wrapper.get('[data-testid="sheriff-all-run-skip"]').trigger('click')
    await wrapper.get('[data-testid="sheriff-election-off"]').trigger('click')
    expect(wrapper.find('[data-testid="sheriff-all-run-skip"]').exists()).toBe(false)

    await wrapper.get('[data-testid="confirm-dual-setup"]').trigger('click')
    document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--primary')!.click()
    await flushPromises()
    expect(useDualGameStore().config.variants).toMatchObject({
      sheriffElection: false,
      sheriffSpeechesWhenAllRun: false,
    })
    wrapper.unmount()
  })
})
