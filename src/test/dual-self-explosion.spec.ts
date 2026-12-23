import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { cardCanSelfExplode, dualCards } from '@/domain/dualCards'
import type { DualMatchVariants } from '@/domain/dualGame'
import { renderGameEvent } from '@/i18n'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { dualSaveKey } from '@/services/dualSaveFile'
import { useDualGameStore } from '@/stores/dualGame'
import { startDualAutosave, useDualSaveStore } from '@/stores/dualSave'
import type { Assignments, Game } from '@/test/dualFixedBoard'
import { playNight, readyFixed } from '@/test/dualFixedBoard'
import { castVotes } from '@/test/dualVoteHelper'
import { mountView } from '@/test/viewHarness'
import DualGameView from '@/views/DualGameView.vue'
import DualSetupView from '@/views/DualSetupView.vue'

type NightPlan = Parameters<typeof playNight>[1]

/**
 * 固定板默认座位：2 狼/乌鸦，3 预言家/狼王，4 女巫/炸弹，5 猎人/守墓人，
 * 6 白痴/定序王子（唯一金宝宝），7 隐狼/长老，1 号上帝是老流氓。
 */
const startElection = (
  candidates: number[],
  night: NightPlan = {},
  options: { assignments?: Assignments; variants?: Partial<DualMatchVariants> } = {},
) => {
  const game = readyFixed({ ...options, round: 1 })
  playNight(game, night)
  game.resolveNight()
  expect(game.confirmSheriffSignup(candidates)).toBe(true)
  expect(game.sheriffElection.stage).toBe('speeches')
  return game
}

/** 两张普狼分在 2、3 号上牌，用来测双爆；隐狼换到 3 号下牌，长老在上牌才能禁言。 */
const twoWolves: Assignments = {
  2: { upper: 'wolf', lower: 'crow' },
  3: { upper: 'wolf', lower: 'hidden_wolf' },
  7: { upper: 'elder', lower: 'seer' },
}
const twoWolfElection = (
  candidates: number[],
  night: NightPlan = {},
  variants: Partial<DualMatchVariants> = {},
  assignments = twoWolves,
) => {
  const game = useDualGameStore()
  game.configure({
    ...defaultDualConfig,
    cardCounts: {
      ...defaultDualConfig.cardCounts,
      villager: 0,
      wolf: 2,
      hidden_wolf: 1,
      crow: 1,
      gravedigger: 1,
      sequence_prince: 1,
      bomb: 1,
      idiot: 1,
      old_rogue: 1,
    },
    variants: { ...defaultDualConfig.variants, ...variants },
  })
  game.$patch({
    assignments: {
      4: { upper: 'witch', lower: 'bomb' },
      5: { upper: 'hunter', lower: 'gravedigger' },
      6: { upper: 'idiot', lower: 'sequence_prince' },
      ...assignments,
    },
    moderatorRole: 'old_rogue',
    goldBabyMarkers: [6],
  })
  expect(game.confirmIdentities()).toBe(true)
  playNight(game, night)
  game.resolveNight()
  game.confirmSheriffSignup(candidates)
  return game
}

/** 白天发言，2 号上牌普狼还活着。 */
const daySpeech = (options: Parameters<typeof readyFixed>[0] = {}, night: NightPlan = {}) => {
  const game = readyFixed(options)
  playNight(game, night)
  game.resolveNight()
  game.closeSettlementWindow()
  game.confirmDawn()
  return game
}

const explode = (game: Game, seat: number, hint: number | null = null) =>
  expect(game.selfExplode(seat, hint)).toBe(true)

/** 走完一夜，回到竞选中断处。 */
const nextMorning = (game: Game, night: NightPlan = {}) => {
  playNight(game, night)
  expect(game.resolveNight()).toBe(true)
}

/** 竞选结束后，结算所有推迟的夜晚并停在天亮公布。 */
const announce = (game: Game) => {
  while (game.settlementWindow?.status === 'candidate-decision') game.continueSettlement()
  expect(game.closeSettlementWindow()).toBe(true)
  if (game.step === 'sheriff-transfer') expect(game.confirmSheriffTransfer(null)).toBe(true)
  expect(game.step).toBe('dawn')
}

const reports = (game: Game) =>
  game.nightDeathReports.map(({ night, deaths, lastWords }) => ({
    night,
    lastWords,
    dead: deaths.map(({ seat, slot }) => `${seat}:${slot}`),
  }))

const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown

describe('狼人自爆规则', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('能否自爆是角色属性：只有普通狼人可以', () => {
    expect(dualCards.filter(({ id }) => cardCanSelfExplode(id)).map(({ id }) => id)).toEqual([
      'wolf',
    ])
    // 1 号上帝拿到普狼也一样可以。
    const game = daySpeech({
      moderatorRole: 'wolf',
      assignments: {
        2: { upper: 'wolf_king', lower: 'crow' },
        3: { upper: 'seer', lower: 'old_rogue' },
      },
    })
    expect(game.selfExplodeSeats).toEqual([1])
    expect(game.selfExplode(2, null)).toBe(false)
    expect(game.selfExplode(7, null)).toBe(false)
    expect(game.knifeHintSeatsFor(1)).toEqual([2, 3, 4, 5, 6, 7])
    explode(game, 1, 4)
    expect(game.isPlayerOut(1)).toBe(true)
  })

  it('1 号上帝的普狼也能在竞选发言时自爆，之后照常恢复竞选', () => {
    const game = readyFixed({
      round: 1,
      moderatorRole: 'wolf',
      assignments: {
        2: { upper: 'wolf_king', lower: 'crow' },
        3: { upper: 'seer', lower: 'old_rogue' },
      },
    })
    playNight(game)
    game.resolveNight()
    game.confirmSheriffSignup([3, 4])
    expect(game.selfExplodeSeats).toEqual([1])
    explode(game, 1, 4)
    expect(game.isPlayerOut(1)).toBe(true)
    expect(game.step).toBe('night-intro')
    nextMorning(game)
    expect(game.step).toBe('sheriff-election')
    expect(game.sheriffElection).toMatchObject({ stage: 'speeches', explodedSeats: [1] })
    expect(game.sheriffCandidateSeats).toEqual([3, 4])
    expect(game.selfExplodeSeats).toEqual([])
  })

  it('下牌普狼没启用时不能自爆，启用后可以', () => {
    const lower = { 2: { upper: 'crow', lower: 'wolf' } } as const
    expect(daySpeech({ assignments: lower }).selfExplodeSeats).toEqual([])
    setActivePinia(createPinia())
    const game = daySpeech({ assignments: lower, dead: ['2:upper'] })
    expect(game.selfExplodeSeats).toEqual([2])
    // 下牌自爆后彻底出局，不能指自己。
    expect(game.knifeHintSeatsFor(2)).not.toContain(2)
  })

  it('只能在竞选发言、PK 发言和白天发言时自爆，报名和投票阶段都不行', () => {
    const game = readyFixed({ round: 1 })
    playNight(game)
    game.resolveNight()
    expect(game.sheriffElection.stage).toBe('signup')
    expect(game.selfExplode(2, null)).toBe(false)
    game.confirmSheriffSignup([3, 4])
    expect(game.selfExplodeSeats).toEqual([2])
    game.confirmSheriffSpeeches()
    expect(game.selfExplode(2, null)).toBe(false)
    const ballots = game.sheriffVoterSeats.map((voterSeat) => ({
      voterSeat,
      targetSeat: { 2: 3, 5: 4 }[voterSeat] ?? null,
    }))
    game.submitSheriffVote(ballots)
    expect(game.selfExplode(2, null)).toBe(false)
    game.confirmSheriffResult()
    expect(game.sheriffElection).toMatchObject({ stage: 'speeches', pkSeats: [3, 4] })
    expect(game.selfExplodeSeats).toEqual([2])
    game.confirmSheriffSpeeches()
    expect(game.selfExplode(2, null)).toBe(false)

    setActivePinia(createPinia())
    const day = daySpeech()
    expect(day.step).toBe('day-speech')
    expect(day.selfExplodeSeats).toEqual([2])
    day.confirmDaySpeeches()
    expect(day.step).toBe('day-vote')
    expect(day.selfExplode(2, null)).toBe(false)
    castVotes(day, { 2: 3, 3: 4 })
    expect(day.selfExplode(2, null)).toBe(false)
    // 放逐平票后的 PK 也算已经进入投票节点（2026-12-23 暂定）。
    expect(day.confirmVoteResult()).toBe(true)
    expect(day.dayVoteTieCandidateSeats).toEqual([3, 4])
    expect(day.selfExplodeSeats).toEqual([])
    expect(day.selfExplode(2, null)).toBe(false)
  })

  it('自爆后立即入夜，只死当前牌；下牌当夜启用，能行动，也能被刀被毒', () => {
    const game = daySpeech()
    explode(game, 2)
    expect(game.step).toBe('night-intro')
    expect(game.round).toBe(3)
    expect(game.deadIdentityKeys).toEqual(['2:upper'])
    expect(game.activeIdentityBySeat(2)).toEqual({ slot: 'lower', roleId: 'crow' })

    playNight(game, { poison: 2, curse: 6 })
    expect(game.crowMarkedSeatForToday).toBe(6)
    game.resolveNight()
    expect(game.settlementWindow?.pendingDeaths.map(({ identityKey }) => identityKey)).toEqual([
      '2:lower',
    ])
  })

  it('当天没有放逐，守墓人当夜没有信息；乌鸦前一夜的诅咒作废', () => {
    const assignments: Assignments = {
      2: { upper: 'wolf', lower: 'hidden_wolf' },
      3: { upper: 'seer', lower: 'elder' },
      7: { upper: 'crow', lower: 'wolf_king' },
    }
    const game = daySpeech({ dead: ['5:upper'], assignments }, { curse: 6 })
    expect(game.crowMarkedSeatForToday).toBe(6)
    explode(game, 2)
    playNight(game, {}, 'gravedigger')
    expect(game.gravediggerResult).toBeNull()
    playNight(game)
    game.resolveNight()
    game.closeSettlementWindow()
    game.confirmDawn()
    expect(game.crowMarkedSeatForToday).toBeNull()
  })

  it('最后一张狼牌自爆时，只给出好人胜利的候选，上帝可以继续', () => {
    const game = daySpeech({ dead: ['7:upper', '3:upper', '3:lower'] })
    explode(game, 2)
    expect(game.decisiveVictory).toMatchObject({
      winner: 'good',
      reason: { code: 'all-wolves-dead', effectType: 'self-explode' },
    })
    expect(game.step).toBe('night-intro')
    game.beginNight()
    expect(game.result).toBeNull()
    expect(game.endGame('good')).toBe(true)
    expect(game.result?.reason).toEqual({ code: 'all-wolves-dead', effectType: 'self-explode' })
  })

  it('狼警长自爆：先移交或撕毁警徽再入夜，不能给自己的下牌', () => {
    const sheriff = () => {
      const game = daySpeech()
      game.$patch({ sheriffSeat: 2, sheriffIdentityKey: '2:upper' })
      explode(game, 2, 4)
      expect(game.step).toBe('sheriff-transfer')
      expect(game.isNight).toBe(false)
      expect(game.confirmSheriffTransfer(2)).toBe(false)
      return game
    }
    const moved = sheriff()
    expect(moved.confirmSheriffTransfer(4)).toBe(true)
    expect(moved.sheriffIdentityKey).toBe('4:upper')
    expect(moved.step).toBe('night-intro')
    expect(moved.round).toBe(3)
    expect(moved.knifeHintForTonight).toBe(4)
    expect(moved.activeIdentityBySeat(2)?.slot).toBe('lower')

    setActivePinia(createPinia())
    const destroyed = sheriff()
    destroyed.confirmSheriffTransfer(null)
    expect(destroyed.sheriffSeat).toBeNull()
    expect(destroyed.step).toBe('night-intro')
  })

  describe('指刀', () => {
    it('可以不指；范围和狼刀相同，含上帝、狼队友，有下牌时含自己，不含已出局的', () => {
      const game = daySpeech({ dead: ['5:upper', '5:lower'] })
      expect(game.knifeHintSeatsFor(2)).toEqual([1, 2, 3, 4, 6, 7])
      expect(game.selfExplode(2, 5)).toBe(false)
      expect(game.step).toBe('day-speech')
      explode(game, 2, 2)
      expect(game.knifeHintForTonight).toBe(2)
      game.undo()
      explode(game, 2, null)
      expect(game.knifeHintForTonight).toBeNull()
    })

    it('只在自爆后的当夜有效，不影响狼队实际刀谁', () => {
      const game = daySpeech({
        assignments: {
          3: { upper: 'wolf_king', lower: 'seer' },
        },
      })
      explode(game, 2, 4)
      playNight(game, { wolf: 6 })
      expect(game.selections.wolfTarget).toBe(6)
      game.resolveNight()
      game.closeSettlementWindow()
      game.confirmDawn()
      expect(game.knifeHintForTonight).toBe(4)
      game.confirmDaySpeeches()
      castVotes(game, {})
      game.confirmVoteResult()
      game.beginNextRound()
      expect(game.knifeHintForTonight).toBeNull()
    })
  })

  describe('竞选中自爆', () => {
    it('不结算也不公布首夜死亡；次夜收齐后回到中断处，自爆者退出竞选', () => {
      const game = startElection([2, 3, 4, 5], { wolf: 6 })
      game.withdrawSheriffCandidates([5])
      explode(game, 2)
      expect(game.step).toBe('night-intro')
      expect(game.round).toBe(2)
      expect(game.nightDeaths).toEqual([])
      expect(game.deadIdentityKeys).toEqual(['2:upper'])
      expect(game.identityLifecycle(6, 'upper')).toBe('active')
      expect(game.events.some(({ type }) => type === 'dawn-announced')).toBe(false)

      nextMorning(game)
      expect(game.step).toBe('sheriff-election')
      expect(game.sheriffElection).toMatchObject({ stage: 'speeches', withdrawnSeats: [5] })
      expect(game.sheriffCandidateSeats).toEqual([3, 4])
      expect(game.deadIdentityKeys).toEqual(['2:upper'])
    })

    it('自爆者的下牌在竞选中按未启用处理：不能投票，也不能第二次自爆', () => {
      const game = twoWolfElection(
        [3, 4],
        {},
        {},
        {
          2: { upper: 'wolf', lower: 'wolf' },
          3: { upper: 'seer', lower: 'crow' },
          7: { upper: 'hidden_wolf', lower: 'elder' },
        },
      )
      explode(game, 2)
      nextMorning(game)
      expect(game.activeIdentityBySeat(2)).toEqual({ slot: 'lower', roleId: 'wolf' })
      expect(game.selfExplodeSeats).toEqual([])
      expect(game.selfExplode(2, null)).toBe(false)
      game.confirmSheriffSpeeches()
      expect(game.sheriffVoterSeats).toEqual([5, 6, 7])

      // 蒙版只管竞选：竞选结束后，下牌普狼在白天发言时可以自爆，也有放逐投票权。
      game.submitSheriffVote([5, 6, 7].map((voterSeat) => ({ voterSeat, targetSeat: 3 })))
      game.confirmSheriffResult()
      announce(game)
      game.confirmDawn()
      expect(game.selfExplodeSeats).toEqual([2])
      expect(game.seatCanVote(2)).toBe(true)
    })

    it('剩一人竞选时，第二天自动当选', () => {
      const game = startElection([2, 3])
      explode(game, 2)
      // 自爆当天不宣布，第二天回到竞选时才有结果。
      expect(game.sheriffElection.outcome).toBeNull()
      nextMorning(game)
      expect(game.sheriffElection).toMatchObject({
        stage: 'result',
        outcome: { reason: 'unopposed', seat: 3 },
      })
      game.confirmSheriffResult()
      expect(game.sheriffIdentityKey).toBe('3:upper')
    })

    it('没上警的狼人也能自爆；唯一能投票的人自爆后，本局没有警长', () => {
      const game = startElection([3, 4, 5, 6, 7])
      explode(game, 2)
      nextMorning(game)
      expect(game.sheriffElection.stage).toBe('speeches')
      expect(game.sheriffVoterSeats).toEqual([])
      game.confirmSheriffSpeeches()
      expect(game.sheriffElection.outcome).toEqual({ decision: 'lost', reason: 'no-voters-left' })
    })

    it('在 PK 台上自爆：剩一人自动当选；剩两人以上继续 PK，自爆者不能重投', () => {
      const pk = (votes: Record<number, number>, candidates: number[]) => {
        const game = startElection(candidates)
        game.confirmSheriffSpeeches()
        game.submitSheriffVote(
          game.sheriffVoterSeats.map((voterSeat) => ({
            voterSeat,
            targetSeat: votes[voterSeat] ?? null,
          })),
        )
        game.confirmSheriffResult()
        explode(game, 2)
        nextMorning(game)
        return game
      }
      const last = pk({ 4: 2, 5: 3 }, [2, 3])
      expect(last.sheriffElection.outcome).toMatchObject({ reason: 'unopposed', seat: 3 })

      setActivePinia(createPinia())
      const rest = pk({ 5: 2, 6: 3, 7: 4 }, [2, 3, 4])
      expect(rest.sheriffElection).toMatchObject({ stage: 'speeches', pkSeats: [2, 3, 4] })
      expect(rest.sheriffCandidateSeats).toEqual([3, 4])
      rest.confirmSheriffSpeeches()
      expect(rest.sheriffVoterSeats).toEqual([5, 6, 7])
      const ballots = [5, 6, 7].map((voterSeat) => ({ voterSeat, targetSeat: 4 }))
      expect(rest.submitSheriffVote(ballots.map((item) => ({ ...item, targetSeat: 2 })))).toBe(
        false,
      )
      expect(rest.submitSheriffVote([...ballots, { voterSeat: 2, targetSeat: 4 }])).toBe(false)
      expect(rest.submitSheriffVote(ballots)).toBe(true)
    })

    it('自爆后才进入 PK 时，自爆者同样不能重投', () => {
      const game = startElection([3, 4, 5])
      explode(game, 2)
      nextMorning(game)
      game.confirmSheriffSpeeches()
      game.submitSheriffVote([
        { voterSeat: 6, targetSeat: 3 },
        { voterSeat: 7, targetSeat: 4 },
      ])
      game.confirmSheriffResult()
      expect(game.sheriffElection.explodedSeats).toEqual([2])
      game.confirmSheriffSpeeches()
      expect(game.sheriffVoterSeats).toEqual([5, 6, 7])
    })

    it('双爆吞警徽：两个不同的玩家自爆后没有警长，不再回到竞选', () => {
      const game = twoWolfElection([4, 5, 6])
      explode(game, 2)
      nextMorning(game)
      expect(game.sheriffElectionCompleted).toBe(false)
      expect(game.selfExplodeSeats).toEqual([3])
      explode(game, 3)
      expect(game.sheriffElectionCompleted).toBe(true)
      expect(game.sheriffSeat).toBeNull()
      expect(game.events.at(-1)).toMatchObject({
        type: 'sheriff-decided',
        payload: { decision: 'lost', reason: 'badge-swallowed' },
      })
      nextMorning(game)
      expect(game.step).toBe('night-resolve')
      expect(game.settlementWindow?.status).toBe('awaiting-close')
    })

    it('白天自爆不算进双爆：竞选中爆一次、当选后白天再爆，警徽还在', () => {
      const game = twoWolfElection([4, 5])
      explode(game, 2)
      nextMorning(game)
      game.withdrawSheriffCandidates([5])
      game.confirmSheriffResult()
      announce(game)
      game.confirmDawn()
      explode(game, 3)
      expect(game.sheriffSeat).toBe(4)
    })
  })
})

describe('首夜结算推迟后的跨夜处理', () => {
  beforeEach(() => setActivePinia(createPinia()))

  /** 首夜 → 2 号竞选中自爆 → 次夜 → 3 号自动当选 → 停在天亮公布。 */
  const twoNights = (
    first: NightPlan,
    second: NightPlan,
    options: Parameters<typeof startElection>[2] = {},
  ) => {
    const game = startElection([2, 3], first, options)
    explode(game, 2)
    nextMorning(game, second)
    game.confirmSheriffResult()
    return game
  }
  // 狼王放在 7 号上牌，2 号自爆后次夜仍有狼队。
  const stillWolves: Assignments = {
    3: { upper: 'seer', lower: 'hidden_wolf' },
    7: { upper: 'wolf_king', lower: 'elder' },
  }

  it('两夜分别公布：首夜死亡有遗言，次夜死亡没有遗言', () => {
    const game = twoNights({ wolf: 6 }, { wolf: 4 }, { assignments: stillWolves })
    announce(game)
    expect(reports(game)).toEqual([
      { night: 1, lastWords: true, dead: ['6:upper'] },
      { night: 2, lastWords: false, dead: ['4:upper'] },
    ])
    game.confirmDawn()
    expect(
      game.events.filter(({ type }) => type === 'dawn-announced').map(({ payload }) => payload),
    ).toEqual([
      { night: 1, lastWords: true, deadIdentityIds: ['6:upper'] },
      { night: 2, lastWords: false, deadIdentityIds: ['4:upper'] },
    ])
  })

  it('首夜该死的牌次夜照常行动，次夜的刀和毒仍落在同一张牌：只死这一张，按首夜死亡', () => {
    // 女巫自己首夜被刀，次夜仍能用毒；狼次夜又刀了首夜被刀的她。
    const game = twoNights({ wolf: 4 }, { wolf: 4, poison: 4 }, { assignments: stillWolves })
    announce(game)
    expect(reports(game)).toEqual([
      { night: 1, lastWords: true, dead: ['4:upper'] },
      { night: 2, lastWords: false, dead: [] },
    ])
    expect(game.activeIdentityBySeat(4)).toEqual({ slot: 'lower', roleId: 'bomb' })
    expect(
      game.events.flatMap((event) =>
        event.type === 'settlement-effect-resolved'
          ? [[event.payload.night, event.payload.effectType, event.payload.status]]
          : [],
      ),
    ).toEqual([
      [1, 'wolf-attack', 'pending-death'],
      [2, 'wolf-attack', 'dying-earlier'],
      [2, 'poison', 'dying-earlier'],
    ])
  })

  it('自爆的牌首夜已被毒：毒药落空，不算夜间死亡；次夜命中的是下牌，按次夜死亡', () => {
    const game = twoNights({ poison: 2 }, { wolf: 2 }, { assignments: stillWolves })
    announce(game)
    expect(reports(game)).toEqual([
      { night: 1, lastWords: true, dead: [] },
      { night: 2, lastWords: false, dead: ['2:lower'] },
    ])
    expect(game.isPlayerOut(2)).toBe(true)
    expect(
      game.events.find(({ type }) => type === 'settlement-effect-resolved')?.payload,
    ).toMatchObject({ status: 'no-effect', targetIdentityIds: ['2:upper'] })
  })

  it('新警长首夜该死时，先处置警徽再公布', () => {
    const game = twoNights({ wolf: 3 }, {}, { assignments: stillWolves })
    expect(game.sheriffIdentityKey).toBe('3:upper')
    game.closeSettlementWindow()
    expect(game.step).toBe('sheriff-transfer')
    expect(game.confirmSheriffTransfer(3)).toBe(false)
    // 竞选已结束，自爆者的下牌可以接警徽。
    expect(game.confirmSheriffTransfer(2)).toBe(true)
    expect(game.sheriffIdentityKey).toBe('2:lower')
    expect(game.step).toBe('dawn')
  })

  it('双爆后，前两夜的死亡留到第三天早上，和第三夜分别公布', () => {
    const game = twoWolfElection([4, 5, 6], { wolf: 6 })
    explode(game, 2)
    nextMorning(game, { wolf: 7 })
    explode(game, 3)
    expect(game.step).toBe('night-intro')
    expect(game.round).toBe(3)
    // 前两夜该死的牌在第三夜仍算未死，毒药还是落在同一张上牌。
    expect(game.identityLifecycle(6, 'upper')).toBe('active')
    expect(game.identityLifecycle(7, 'upper')).toBe('active')
    nextMorning(game, { poison: 7 })
    announce(game)
    expect(reports(game)).toEqual([
      { night: 1, lastWords: true, dead: ['6:upper'] },
      { night: 2, lastWords: false, dead: ['7:upper'] },
      { night: 3, lastWords: false, dead: [] },
    ])
  })

  it('双爆时三夜都命中同一张牌，只死一次，按最早的那一夜死亡', () => {
    const game = twoWolfElection([4, 5, 6], { wolf: 6 })
    explode(game, 2)
    nextMorning(game, { wolf: 6 })
    explode(game, 3)
    nextMorning(game, { poison: 6 })
    announce(game)
    expect(reports(game)).toEqual([
      { night: 1, lastWords: true, dead: ['6:upper'] },
      { night: 2, lastWords: false, dead: [] },
      { night: 3, lastWords: false, dead: [] },
    ])
    expect(game.activeIdentityBySeat(6)?.slot).toBe('lower')
  })

  it.each([
    [false, false],
    [true, true],
  ])('猎人首夜被刀、次夜中毒：配置为 %s 时能否开枪为 %s', (allowed, shoots) => {
    expect(defaultDualConfig.variants.laterNightPoisonAllowsShot).toBe(false)
    const game = twoNights(
      { wolf: 5 },
      { poison: 5 },
      { assignments: stillWolves, variants: { laterNightPoisonAllowsShot: allowed } },
    )
    announce(game)
    game.confirmDawn()
    expect(game.step).toBe(shoots ? 'death-shot' : 'day-speech')
    expect(game.nightDeaths).toMatchObject([{ seat: 5, source: 'wolf', night: 1 }])
  })

  it('同一夜又刀又毒，或首夜先中毒，都不受这项配置影响，仍不能开枪', () => {
    const variants = { laterNightPoisonAllowsShot: true }
    const plans: Array<[NightPlan, NightPlan]> = [
      [{ wolf: 5, poison: 5 }, {}],
      [{}, { wolf: 5, poison: 5 }],
      [{ poison: 5 }, { wolf: 5 }],
    ]
    for (const [first, second] of plans) {
      setActivePinia(createPinia())
      const game = twoNights(first, second, { assignments: stillWolves, variants })
      announce(game)
      game.confirmDawn()
      expect(game.step).toBe('day-speech')
    }
  })

  it('次夜被刀的枪牌照常能开枪', () => {
    const game = twoNights({}, { wolf: 5 }, { assignments: stillWolves })
    announce(game)
    game.confirmDawn()
    expect(game.step).toBe('death-shot')
  })

  it('首夜先刀死最后的金宝宝，胜负按夜晚先后判断', () => {
    const game = startElection([2, 3], { wolf: 6 }, { assignments: stillWolves })
    game.$patch({ deadIdentityKeys: ['6:lower', '3:lower'] })
    explode(game, 2)
    nextMorning(game, { poison: 7 })
    game.confirmSheriffResult()
    expect(game.currentVictoryCandidate?.winner).toBe('wolf')
    game.continueSettlement()
    expect(game.currentVictoryCandidate?.winner).toBe('good')
    expect(game.decisiveVictory?.winner).toBe('wolf')
  })

  describe('老流氓', () => {
    // 老流氓在 6 号上牌，白痴换给 1 号上帝。
    const rogue: Assignments = {
      ...stillWolves,
      6: { upper: 'old_rogue', lower: 'sequence_prince' },
    }
    const options = { assignments: rogue, moderatorRole: 'idiot' as const }
    const due = (game: Game) =>
      game.delayedOldRogueDeaths.map((death) => death.diesAfterSpeechOnRound)

    it('首夜中毒、竞选中自爆：顺延到下一个白天发言结束后死亡', () => {
      const game = startElection([2, 3], { poison: 6 }, options)
      expect(due(game)).toEqual([1])
      explode(game, 2)
      expect(due(game)).toEqual([2])
      nextMorning(game)
      game.confirmSheriffResult()
      announce(game)
      expect(reports(game).flatMap(({ dead }) => dead)).toEqual([])
      game.confirmDawn()
      expect(game.step).toBe('day-speech')
      expect(game.identityLifecycle(6, 'upper')).toBe('active')
      game.confirmDaySpeeches()
      expect(game.step).toBe('old-rogue-resolve')
      game.resolveDueOldRogueDeaths()
      expect(game.settlementWindow?.pendingDeaths).toMatchObject([{ identityKey: '6:upper' }])
    })

    it('双爆时连续顺延，到第三天发言结束后才死亡', () => {
      const game = twoWolfElection([4, 5, 6], { poison: 1 })
      explode(game, 2)
      nextMorning(game)
      explode(game, 3)
      expect(due(game)).toEqual([3])
      nextMorning(game)
      announce(game)
      expect(reports(game).flatMap(({ dead }) => dead)).toEqual([])
      game.confirmDawn()
      expect(game.identityLifecycle(1, 'god')).toBe('active')
      game.confirmDaySpeeches()
      game.resolveDueOldRogueDeaths()
      expect(game.settlementWindow?.pendingDeaths).toMatchObject([{ identityKey: '1:god' }])
    })

    it('白天发言被自爆打断：当天不死，再顺延一天；复盘写明', () => {
      const game = daySpeech(options, { poison: 6 })
      explode(game, 2)
      expect(due(game)).toEqual([3])
      expect(game.events.find(({ type }) => type === 'old-rogue-postponed')?.payload).toEqual({
        actorIdentityId: '6:upper',
        cause: 'poison',
        diesAfterSpeechOnRound: 3,
      })
      expect(game.deadIdentityKeys).toEqual(['2:upper'])
    })

    it('顺延期间被狼刀死的，按被刀的那一夜死亡，之后不再结算', () => {
      const game = startElection([2, 3], { poison: 6 }, options)
      explode(game, 2)
      nextMorning(game, { wolf: 6 })
      game.confirmSheriffResult()
      announce(game)
      expect(reports(game)).toMatchObject([{ dead: [] }, { night: 2, dead: ['6:upper'] }])
      game.confirmDawn()
      game.confirmDaySpeeches()
      expect(game.step).toBe('day-vote')
    })

    it('首夜被刀、次夜中毒：已经按首夜死亡，不再进入中毒状态', () => {
      const game = startElection([2, 3], { wolf: 6 }, options)
      explode(game, 2)
      nextMorning(game, { poison: 6 })
      expect(game.delayedOldRogueDeaths).toEqual([])
      game.confirmSheriffResult()
      announce(game)
      expect(reports(game)).toMatchObject([{ dead: ['6:upper'] }, { dead: [] }])
    })
  })

  describe('禁言顺延', () => {
    const silenced = (variants: Partial<DualMatchVariants> = {}) => {
      const game = twoWolfElection([4, 5, 6], { silence: 5 }, variants)
      explode(game, 2)
      return game
    }

    it('默认顺延：首夜和次夜被禁言的玩家第二天一起生效，只管一天', () => {
      expect(defaultDualConfig.variants.silenceCarriesOver).toBe(true)
      const game = silenced()
      nextMorning(game, { silence: 4 })
      expect(game.silencedSeatsForToday).toEqual([4, 5])
      game.withdrawSheriffCandidates([5, 6])
      game.confirmSheriffResult()
      announce(game)
      game.confirmDawn()
      game.confirmDaySpeeches()
      expect(game.silencedSeatsForToday).toEqual([4, 5])
      castVotes(game, {})
      game.confirmVoteResult()
      game.beginNextRound()
      expect(game.silencedSeatsForToday).toEqual([])
    })

    it('双爆时，三夜被禁言的玩家第三天一起生效', () => {
      const game = silenced()
      nextMorning(game, { silence: 4 })
      explode(game, 3)
      nextMorning(game, { silence: 6 })
      announce(game)
      game.confirmDawn()
      expect(game.step).toBe('day-speech')
      expect(game.silencedSeatsForToday).toEqual([4, 5, 6])
    })

    it('配置为不顺延时，只剩次夜的禁言', () => {
      const game = silenced({ silenceCarriesOver: false })
      nextMorning(game, { silence: 4 })
      expect(game.silencedSeatsForToday).toEqual([4])
    })

    it('白天发言开始后才自爆的，不顺延', () => {
      const game = daySpeech({ dead: ['7:upper'] }, { silence: 5 })
      expect(game.silencedSeatsForToday).toEqual([5])
      explode(game, 2)
      expect(game.silencedSeatsForToday).toEqual([])
      expect(game.events.some(({ type }) => type === 'silence-carried-over')).toBe(false)
    })
  })
})

describe('自爆的复盘、撤销与存档', () => {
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

  const doubleExplosion: Array<(game: Game) => unknown> = [
    (game) => game.selfExplode(2, 4),
    (game) => playNight(game, { wolf: 7, silence: 4 }),
    (game) => game.resolveNight(),
    (game) => game.selfExplode(3, null),
    (game) => playNight(game, { poison: 7 }),
    (game) => game.resolveNight(),
    (game) => game.closeSettlementWindow(),
    (game) => game.confirmDawn(),
  ]

  it('自爆、指刀、顺延和跨夜结算都写进复盘，中英文都能显示', () => {
    const game = twoWolfElection([4, 5, 6], { wolf: 6, silence: 5 })
    const from = game.events.length
    for (const act of doubleExplosion) act(game)
    const shown = new Set([
      'self-exploded',
      'silence-carried-over',
      'sheriff-decided',
      'settlement-effect-resolved',
      'dawn-announced',
    ])
    const render = (locale: 'zh-CN' | 'en') =>
      game.events
        .slice(from)
        .filter(({ type }) => shown.has(type))
        .map(
          (event) =>
            renderGameEvent(event, locale, {
              identityLabel: (id) => id,
              formatList: (items) => items.join('、'),
            }).detail,
        )
    expect(render('zh-CN')).toEqual([
      '2:upper在警长竞选发言时自爆，立即入夜；指刀 4 号。',
      '竞选因自爆中断，5号的禁言顺延到第2天。',
      '3:upper在警长竞选发言时自爆，立即入夜；没有指刀。',
      '竞选因自爆中断，4、5号的禁言顺延到第3天。',
      '竞选中两名狼人先后自爆，警徽被吞，本局没有警长。',
      '首夜的狼刀命中6:upper：进入待死亡；死因：wolf-attack。',
      '第 2 夜的狼刀命中7:upper：进入待死亡；死因：wolf-attack。',
      '第 3 夜的毒药命中7:upper：这张牌已按更早的一夜死亡；死因：poison。',
      '首夜死亡身份：6:upper（有遗言）。',
      '第 2 夜死亡身份：7:upper（没有遗言）。',
      '第 3 夜死亡身份：无。',
    ])
    for (const detail of render('en')) {
      expect(detail.replaceAll('、', ',')).not.toMatch(/[\u3400-\u9fff]|\{\w+\}/u)
    }
  })

  it('每一步都能刷新恢复；逐步撤销能回到自爆前', async () => {
    twoWolfElection([4, 5, 6], { wolf: 6, silence: 5 })
    const before = plain({ ...useDualGameStore().$state, history: null })
    const steps = useDualGameStore().history.length
    for (const act of doubleExplosion) {
      act(useDualGameStore())
      await nextTick()
      const expected = plain(useDualGameStore().$state)
      reloadPage()
      expect(useDualSaveStore().resume()).toBe(true)
      expect(plain(useDualGameStore().$state)).toEqual(expected)
    }
    const game = useDualGameStore()
    expect(game.step).toBe('day-speech')
    while (game.history.length > steps) expect(game.undo()).toBe(true)
    expect(plain({ ...game.$state, history: null })).toEqual(before)
  })

  /** 把当前存档改回版本 2：没有自爆状态，也没有两项新配置。 */
  const downgradeSave = () => {
    const file = JSON.parse(localStorage.getItem(dualSaveKey)!)
    file.version = 2
    delete file.state.config.variants.laterNightPoisonAllowsShot
    delete file.state.config.variants.silenceCarriesOver
    for (const state of [file.state, ...file.state.history]) {
      delete state.suspendedNights
      delete state.knifeHint
      delete state.carriedSilencedSeats
      delete state.sheriffElection.explodedSeats
    }
    localStorage.setItem(dualSaveKey, JSON.stringify(file))
  }

  it('版本 2 的旧存档停在竞选中时，恢复后可以直接自爆并走完', async () => {
    twoWolfElection([4, 5, 6], { wolf: 6 })
    await nextTick()
    downgradeSave()
    reloadPage()
    expect(useDualSaveStore().resume()).toBe(true)
    const game = useDualGameStore()
    expect(game.config.variants).toMatchObject({
      laterNightPoisonAllowsShot: false,
      silenceCarriesOver: true,
    })
    for (const act of doubleExplosion) act(game)
    expect(game.step).toBe('day-speech')
    while (game.history.length) expect(game.undo()).toBe(true)
    expect(game.suspendedNights).toEqual([])
  })

  it('推迟的夜晚或指刀内容损坏时，不会载入', async () => {
    const game = twoWolfElection([4, 5, 6], { wolf: 6 })
    explode(game, 2, 4)
    await nextTick()
    const saved = localStorage.getItem(dualSaveKey)!
    for (const broken of [{ suspendedNights: [{ round: 1 }] }, { knifeHint: { seat: '4' } }]) {
      const file = JSON.parse(saved)
      Object.assign(file.state, broken)
      localStorage.setItem(dualSaveKey, JSON.stringify(file))
      reloadPage()
      expect(useDualSaveStore().resume()).toBe(false)
      expect(useDualSaveStore().problem).toBe('damaged')
    }
  })
})

describe('自爆界面', () => {
  const setup = async (start: () => Game) => {
    const { wrapper } = await mountView(DualGameView, '/dual/game', start)
    const game = useDualGameStore()
    const next = async (label: string) => {
      const button = wrapper.get('[data-testid="dual-continue"]')
      expect(button.text()).toBe(label)
      await button.trigger('click')
    }
    const press = async (selector: string) => {
      document.body.querySelector<HTMLButtonElement>(selector)!.click()
      await nextTick()
    }
    const selfExplode = async (seat: number, hint: number | 'none') => {
      await wrapper.get('[data-testid="dual-self-explode"]').trigger('click')
      await press(`[data-explode-seat="${seat}"]`)
      await press(`[data-knife-hint="${hint}"]`)
      await press('[data-testid="dual-self-explode-confirm"]')
    }
    return { wrapper, game, next, press, selfExplode }
  }

  it('竞选中自爆、入夜念出指刀、第二天恢复竞选、分别公布两夜', async () => {
    const { wrapper, game, next, selfExplode } = await setup(() =>
      twoWolfElection([2, 4], { wolf: 6 }),
    )
    await selfExplode(2, 5)
    expect(wrapper.text()).toContain('有狼人自爆。现在天黑，所有玩家请闭眼。')
    expect(wrapper.text()).toContain('先不要公布之前的夜间死亡')

    playNight(game, {}, 'wolves')
    await nextTick()
    expect(wrapper.text()).toContain('自爆的狼指刀 5 号，请狼人选择今晚要刀的玩家。')
    playNight(game, { wolf: 7 }, 'witch-info')
    await nextTick()
    expect(wrapper.text()).not.toContain('指刀')
    playNight(game)
    await nextTick()
    await next('回到警长竞选（暂不结算）')
    expect(wrapper.text()).toContain('天亮了，请睁眼。警长竞选继续。')
    expect(wrapper.get('[data-testid="dual-sheriff-announcement"]').text()).toBe(
      '只有 4 号竞选，自动当选警长',
    )
    await next('宣布完成，结算前两夜效果')
    await next('关闭结算窗口')
    const lines = wrapper.findAll('[data-testid="dual-dawn-announcement"]')
    expect(lines.map((line) => line.text())).toEqual([
      '首夜：6 号失去一张身份牌',
      '第 2 夜：7 号失去一张身份牌',
    ])
    expect(wrapper.get('.dawn-result').text()).toContain('没有遗言')
    wrapper.unmount()
  })

  it('没有生效普通狼队时照样念指刀；没有指刀时念原来的主持词', async () => {
    const { wrapper, game } = await setup(() => daySpeech())
    explode(game, 2, 4)
    playNight(game, {}, 'wolves')
    await nextTick()
    expect(game.hasActiveWolfTeam).toBe(false)
    expect(wrapper.text()).toContain('自爆的狼指刀 4 号，请狼人选择今晚要刀的玩家。')
    while (game.step !== 'day-speech') game.undo()
    explode(game, 2, null)
    playNight(game, {}, 'wolves')
    await nextTick()
    expect(wrapper.text()).not.toContain('指刀')
    wrapper.unmount()

    // 其它狼牌都已死亡时，刀在隐狼手里，她的环节也要念。
    const carrying = await setup(() => daySpeech({ dead: ['3:upper', '3:lower'] }))
    explode(carrying.game, 2, 4)
    playNight(carrying.game, {}, 'hidden-wolf-action')
    await nextTick()
    expect(carrying.game.hiddenWolfCanCarry).toBe(true)
    expect(carrying.wrapper.text()).toContain('自爆的狼指刀 4 号。')
    carrying.wrapper.unmount()
  })

  it('白天自爆：必须先答完指刀才能确认，可以取消；投票阶段没有入口', async () => {
    const { wrapper, game, next, press, selfExplode } = await setup(() =>
      daySpeech({ dead: ['7:upper'] }, { silence: 5 }),
    )
    expect(wrapper.text()).toContain('5 号被禁言')
    await wrapper.get('[data-testid="dual-self-explode"]').trigger('click')
    const confirm = () =>
      document.body.querySelector<HTMLButtonElement>('[data-testid="dual-self-explode-confirm"]')!
    // 只有一个狼人能自爆时直接选好。
    expect(confirm().textContent).toContain('确认 2 号自爆')
    expect(confirm().disabled).toBe(true)
    await press('[data-knife-hint="none"]')
    expect(confirm().disabled).toBe(false)
    await press('.ballot-menu .app-button--quiet')
    expect(game.step).toBe('day-speech')

    await next('发言结束，开始投票')
    expect(wrapper.find('[data-testid="dual-self-explode"]').exists()).toBe(false)
    await wrapper.get('[data-testid="dual-undo"]').trigger('click')
    await selfExplode(2, 2)
    expect(game.step).toBe('night-intro')
    expect(game.knifeHintForTonight).toBe(2)
    wrapper.unmount()
  })

  it('没有能自爆的牌时，按钮不能点并说明原因', async () => {
    const { wrapper } = await setup(() => daySpeech({ dead: ['2:upper'] }))
    expect(wrapper.get('[data-testid="dual-self-explode"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('只有普通狼人可以自爆')
    wrapper.unmount()
  })

  it('最后一张狼牌自爆后，入夜页直接提供结束面板', async () => {
    const { wrapper, selfExplode } = await setup(() =>
      daySpeech({ dead: ['7:upper', '3:upper', '3:lower'] }),
    )
    await selfExplode(2, 'none')
    expect(wrapper.get('.game-page > .end-game-panel').text()).toContain('自爆结算后')
    wrapper.unmount()
  })

  it('开局配置提供两项新规则，默认顺延禁言、不能开枪', async () => {
    const { wrapper } = await mountView(DualSetupView, '/dual/setup')
    expect(wrapper.get('[data-testid="silence-carry-on"]').classes()).toContain('active')
    expect(wrapper.get('[data-testid="later-poison-shot-forbidden"]').classes()).toContain('active')
    await wrapper.get('[data-testid="silence-carry-off"]').trigger('click')
    await wrapper.get('[data-testid="later-poison-shot-allowed"]').trigger('click')
    await wrapper.get('[data-testid="confirm-dual-setup"]').trigger('click')
    document.body.querySelector<HTMLButtonElement>('.confirm-dialog .app-button--primary')!.click()
    await flushPromises()
    expect(useDualGameStore().config.variants).toMatchObject({
      silenceCarriesOver: false,
      laterNightPoisonAllowsShot: true,
    })
    wrapper.unmount()
  })
})
