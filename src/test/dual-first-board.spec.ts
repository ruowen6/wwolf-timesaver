import { describe, expect, it } from 'vitest'
import { firstDualBoardPreset, presetIdentityCount } from '@/domain/dualBoardPresets'
import { firstDualBoardNightOrder } from '@/domain/dualNightOrder'

describe('第一套固定双身份板子', () => {
  it('由预巫猎、狼王普狼隐狼和七张功能民组成 13 张牌', () => {
    expect(presetIdentityCount(firstDualBoardPreset)).toBe(13)
    expect(firstDualBoardPreset.cardCounts).toMatchObject({
      seer: 1,
      witch: 1,
      hunter: 1,
      wolf_king: 1,
      wolf: 1,
      hidden_wolf: 1,
      elder: 1,
      crow: 1,
      gravedigger: 1,
      sequence_prince: 1,
      bomb: 1,
      idiot: 1,
      old_rogue: 1,
    })
  })

  it('夜间顺序与需求文档一致', () => {
    expect(firstDualBoardNightOrder.map((step) => step.id)).toEqual([
      'elder',
      'wolf-team',
      'hidden-wolf-action',
      'witch',
      'hunter-status',
      'wolf-king-status',
      'crow',
      'gravedigger',
      'sequence_prince',
      'bomb',
      'idiot',
      'old_rogue',
      'hidden-wolf-learn',
      'seer',
    ])
  })

  it('只在首夜登记的角色被明确标记', () => {
    const firstNightOnly = firstDualBoardNightOrder
      .filter((step) => step.firstNightOnly)
      .flatMap((step) => step.roleIds)

    expect(firstNightOnly).toEqual(['sequence_prince', 'bomb', 'idiot', 'old_rogue'])
  })
})
