import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import DualRoundTable from '@/components/dual/DualRoundTable.vue'
import { createSettlementWindow, queueSettlementEffect } from '@/domain/dualSettlement'
import { firstDualBoardPreset } from '@/domain/dualBoardPresets'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'
import { castVotes, exileByVote } from '@/test/dualVoteHelper'

const readyDemo = () => {
  const game = useDualGameStore()
  game.configure({
    ...defaultDualConfig,
    cardCounts: { ...defaultDualConfig.cardCounts },
    variants: {
      ...defaultDualConfig.variants,
      rolePriority: [...defaultDualConfig.variants.rolePriority],
    },
  })
  game.loadDemoAssignments()
  game.$patch({ identityConfirmed: true, step: 'night-intro' })
  return game
}

describe('双身份实际角色技能', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('禁言和乌鸦效果作用于当天玩家，且不得连续两夜选同一座位', () => {
    const game = readyDemo()
    game.adminUpdateIdentity(2, 'upper', 'elder', true)
    game.$patch({ step: 'elder' })

    expect(game.confirmElderTarget(4)).toBe(true)
    expect(game.silencedSeatsForToday).toEqual([4])
    game.$patch({ step: 'elder', round: 2 })
    expect(game.confirmElderTarget(4)).toBe(false)
    expect(game.confirmElderTarget(5)).toBe(true)

    game.adminUpdateIdentity(3, 'upper', 'crow', true)
    game.$patch({ step: 'crow' })
    expect(game.confirmCrowTarget(6)).toBe(true)
    expect(game.crowMarkedSeatForToday).toBe(6)
    game.$patch({ step: 'crow', round: 3 })
    expect(game.confirmCrowTarget(6)).toBe(false)
  })

  it('隐狼学习后，精确查验显示学习身份但阵营仍为好人', () => {
    const game = readyDemo()
    game.config.variants.seerRevealsRole = true
    game.adminUpdateIdentity(2, 'upper', 'hidden_wolf', true)
    game.adminUpdateIdentity(4, 'upper', 'seer', true)

    expect(game.confirmHiddenWolfLearn(4)).toBe(true)
    expect(game.hiddenWolfLearnedRole('2:upper')).toBe('seer')
    expect(game.confirmSeerTarget(2)).toBe(true)
    expect(game.seerResult).toEqual({ camp: 'good', roleId: 'seer' })

    const table = mount(DualRoundTable, {
      props: {
        modelValue: [],
        mode: 'target',
        label: '玩家圆桌',
        centerLabel: '查看身份',
      },
    })
    expect(table.text()).toContain('隐狼（已学习预言家身份）')
    table.unmount()
  })

  it('玩家圆桌在具体的警长身份牌右上角显示警徽星标', () => {
    const game = readyDemo()
    game.$patch({ sheriffSeat: 4, sheriffIdentityKey: '4:upper' })

    const table = mount(DualRoundTable, {
      props: {
        modelValue: [],
        mode: 'target',
        label: '玩家圆桌',
        centerLabel: '查看身份',
      },
    })

    const sheriffCard = table.get('[data-identity-key="4:upper"]')
    expect(sheriffCard.get('[data-testid="dual-sheriff-badge"]').text()).toBe('★')
    expect(sheriffCard.attributes('aria-label')).toContain('当前警长')
    expect(table.findAll('[data-testid="dual-sheriff-badge"]')).toHaveLength(1)
    table.unmount()
  })

  it('猎人夜间死亡后先完成夜间结算，天亮公布后才可以开枪', () => {
    const game = readyDemo()
    game.settlementWindow = createSettlementWindow('shot-night', 'night')
    game.settlementWindow = queueSettlementEffect(game.settlementWindow, {
      id: 'shot-night:wolf',
      type: 'wolf-attack',
      sourceIdentityKeys: ['2:upper'],
      targetIdentityKeys: ['5:upper'],
      resourceConsumptions: [],
    })
    game.settlementReturnStep = 'dawn'

    expect(game.resolveSettlementUntilDecision()).toBe(true)
    expect(game.step).not.toBe('death-shot')
    expect(game.deferredDeathSkillIdentityKeys).toEqual(['5:upper'])
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.step).toBe('dawn')
    expect(game.confirmDawn()).toBe(true)
    expect(game.step).toBe('death-shot')
    expect(game.currentDeathShotIdentityKey).toBe('5:upper')
    expect(game.confirmDeathShot(2)).toBe(true)
    expect(game.identityResource('5:upper', 'shot')).toBe(0)
    expect(game.settlementWindow.pendingDeaths.map((death) => death.identityKey)).toEqual([
      '2:upper',
    ])
  })

  it('放逐首次平票进入限定 PK 重投，重投仍平票则无人被放逐', () => {
    const game = readyDemo()
    game.$patch({ step: 'day-vote' })

    expect(castVotes(game, { 3: 2, 5: 4 })).toBe(true)
    expect(game.confirmVoteResult()).toBe(true)
    expect(game.step).toBe('day-vote')
    expect(game.dayVoteTieCandidateSeats).toEqual([2, 4])
    expect(game.dayVoteVoterSeats).toEqual([3, 5, 6, 7])
    expect(castVotes(game, { 5: 3 })).toBe(false)
    expect(
      game.submitDayVote([2, 3, 5, 6].map((voterSeat) => ({ voterSeat, targetSeat: null }))),
    ).toBe(false)

    expect(castVotes(game, { 3: 2, 5: 4 })).toBe(true)
    expect(game.confirmVoteResult()).toBe(true)
    expect(game.step).toBe('day-result')
    expect(game.selections.exileTarget).toBeNull()
    expect(game.settlementWindow).toBeNull()
    expect(game.events.at(-1)).toEqual(
      expect.objectContaining({
        type: 'exile-tied',
        payload: expect.objectContaining({ attempt: 2, decision: 'no-exile' }),
      }),
    )
  })

  it('定序王子可撤销首次投票；白痴翻牌后免疫放逐并失去投票权', () => {
    const game = readyDemo()
    game.adminUpdateIdentity(2, 'upper', 'sequence_prince', true)
    game.adminUpdateIdentity(3, 'upper', 'idiot', true)
    game.$patch({ step: 'day-vote' })

    expect(exileByVote(game, 3, [2, 4])).toBe(true)
    expect(game.step).toBe('sequence-prince-decision')
    expect(game.confirmSequencePrince(true)).toBe(true)
    expect(game.step).toBe('day-vote')
    expect(game.settlementWindow).toBeNull()

    expect(exileByVote(game, 3, [2, 4])).toBe(true)
    expect(game.step).toBe('idiot-reveal')
    expect(game.confirmIdiotReveal(true)).toBe(true)
    expect(game.settlementWindow?.status).toBe('awaiting-close')
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.deadIdentityKeys).not.toContain('3:upper')
    expect(game.seatCanVote(3)).toBe(false)
  })

  it('炸弹人在次日炸中原投票玩家的当前牌，多目标属于同一同时死亡组', () => {
    const game = readyDemo()
    game.adminUpdateIdentity(2, 'upper', 'bomb', true)
    game.$patch({ step: 'day-vote' })

    expect(exileByVote(game, 2, [3, 4])).toBe(true)
    expect(game.settlementWindow?.status).toBe('awaiting-close')
    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.pendingBomb).toEqual({
      sourceIdentityKey: '2:upper',
      voterSeats: [3, 4],
      detonatesOnRound: 2,
    })

    game.beginNextRound()
    game.$patch({ step: 'dawn' })
    expect(game.confirmDawn()).toBe(true)
    expect(game.step).toBe('bomb-resolve')
    expect(game.settlementWindow?.pendingDeaths.map((death) => death.identityKey)).toEqual([
      '3:upper',
      '4:upper',
    ])
    expect(game.settlementWindow?.deathGroups).toEqual([
      expect.objectContaining({ simultaneous: true, identityKeys: ['3:upper', '4:upper'] }),
    ])
  })

  it('老流氓被毒后不立即死亡，而在次日发言结束时进入死亡结算', () => {
    const game = readyDemo()
    game.adminUpdateIdentity(5, 'upper', 'old_rogue', true)
    game.beginNight()

    expect(game.confirmWitchPoison(5)).toBe(true)
    expect(game.delayedOldRogueDeaths).toEqual([
      { identityKey: '5:upper', cause: 'poison', diesAfterSpeechOnRound: 1 },
    ])
    expect(game.settlementWindow?.effects).toEqual([])
    game.resolveSettlementUntilDecision()
    game.closeSettlementWindow()
    expect(game.activeIdentityBySeat(5)?.roleId).toBe('old_rogue')

    game.confirmDawn()
    expect(game.step).toBe('day-speech')
    game.confirmDaySpeeches()
    expect(game.step).toBe('old-rogue-resolve')
    game.resolveDueOldRogueDeaths()
    expect(game.settlementWindow?.pendingDeaths).toEqual([
      expect.objectContaining({ identityKey: '5:upper', causes: ['poison'] }),
    ])
  })

  it('首夜下毒时身份尚未登记，后来登记为老流氓仍会延迟到发言结束', () => {
    const game = useDualGameStore()
    game.configure({
      ...defaultDualConfig,
      boardPresetId: firstDualBoardPreset.id,
      cardCounts: { ...firstDualBoardPreset.cardCounts },
      variants: {
        ...defaultDualConfig.variants,
        rolePriority: [...defaultDualConfig.variants.rolePriority],
      },
    })
    game.beginNight()
    game.registerRole('wolf', ['2:upper'])
    expect(game.confirmWolfTarget(4)).toBe(true)
    game.registerRole('witch', ['4:upper'])
    expect(game.confirmWitchPoison(5)).toBe(true)
    expect(game.settlementWindow?.effects.some((effect) => effect.type === 'poison')).toBe(true)

    game.registerRole('old_rogue', ['5:upper'])
    expect(game.resolveSettlementUntilDecision()).toBe(true)
    expect(game.settlementWindow?.pendingDeaths.map((death) => death.identityKey)).toEqual([
      '4:upper',
    ])
    expect(game.delayedOldRogueDeaths).toEqual([
      { identityKey: '5:upper', cause: 'poison', diesAfterSpeechOnRound: 1 },
    ])

    expect(game.closeSettlementWindow()).toBe(true)
    expect(game.activeIdentityBySeat(5)?.roleId).toBe('old_rogue')
    expect(game.confirmDawn()).toBe(true)
    expect(game.confirmDaySpeeches()).toBe(true)
    expect(game.step).toBe('old-rogue-resolve')
    expect(game.activeIdentityBySeat(5)?.roleId).toBe('old_rogue')
    expect(game.resolveDueOldRogueDeaths()).toBe(true)
    expect(game.settlementWindow?.pendingDeaths).toEqual([
      expect.objectContaining({ identityKey: '5:upper', causes: ['poison'] }),
    ])
  })

  it('狼美人死亡后依次带走前一夜魅惑身份，被连带的猎人不能开枪', () => {
    const game = readyDemo()
    game.adminUpdateIdentity(2, 'upper', 'wolf_beauty', true)
    expect(game.confirmWolfBeautyCharm(5)).toBe(true)
    game.settlementWindow = createSettlementWindow('beauty-day', 'day')
    game.settlementWindow = queueSettlementEffect(game.settlementWindow, {
      id: 'beauty-day:exile',
      type: 'exile',
      sourceIdentityKeys: [],
      targetIdentityKeys: ['2:upper'],
      resourceConsumptions: [],
    })
    game.settlementReturnStep = 'day-result'
    game.$patch({ step: 'day-result' })

    expect(game.resolveSettlementUntilDecision()).toBe(true)
    expect(game.settlementWindow?.pendingDeaths).toEqual([
      expect.objectContaining({ identityKey: '2:upper', causes: ['exile'] }),
      expect.objectContaining({ identityKey: '5:upper', causes: ['charm'] }),
    ])
    expect(game.currentDeathShotIdentityKey).toBeNull()
    expect(game.step).toBe('day-result')
  })
})
