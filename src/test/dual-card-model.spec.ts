import { describe, expect, it } from 'vitest'
import {
  applyHiddenWolfLearnedRole,
  deriveHolderCamp,
  dualCardById,
  isCivilianCard,
  isGoldBabyCombination,
} from '@/domain/dualCards'
import { dualCardInstanceId } from '@/domain/dualGame'
import type { DualCardInstance } from '@/domain/dualGame'

describe('双身份卡牌数据模型', () => {
  it('金宝宝只由两张平民类别牌自动推导', () => {
    expect(isGoldBabyCombination('villager', 'elder')).toBe(true)
    expect(isGoldBabyCombination('villager', 'hunter')).toBe(false)
    expect(isGoldBabyCombination('seer', 'witch')).toBe(false)
  })

  it('玩家任意一张牌为狼牌时归属狼人阵营', () => {
    expect(deriveHolderCamp(['seer', 'wolf'])).toBe('wolf')
    expect(deriveHolderCamp(['villager', 'hunter'])).toBe('good')
  })

  it('技能资源明确属于身份实例而不是玩家', () => {
    expect(dualCardById.witch.resourceSpecs).toEqual([
      { id: 'antidote', initial: 1 },
      { id: 'poison', initial: 1 },
    ])
    expect(dualCardById.hunter.resourceSpecs).toEqual([{ id: 'shot', initial: 1 }])
    expect(dualCardInstanceId(4, 'upper')).not.toBe(dualCardInstanceId(4, 'lower'))
  })

  it('白痴等未来角色的金宝宝资格应由最终类别决定', () => {
    expect(isCivilianCard('villager')).toBe(true)
    expect(isCivilianCard('hunter')).toBe(false)
  })

  it('隐狼学习身份只增加实例状态，不改变定义或技能身份', () => {
    const hiddenWolf: DualCardInstance = {
      id: dualCardInstanceId(3, 'upper'),
      definitionId: 'hidden_wolf',
      seat: 3,
      slot: 'upper',
      lifecycle: 'active',
      resources: {},
      statuses: [],
    }

    const learned = applyHiddenWolfLearnedRole(hiddenWolf, 'seer')

    expect(learned.definitionId).toBe('hidden_wolf')
    expect(learned.statuses).toEqual([{ type: 'hidden-wolf-learned-role', learnedRoleId: 'seer' }])
    expect(dualCardById.hidden_wolf.abilityIds).toEqual([
      'hidden-wolf-action',
      'hidden-wolf-learn-role',
    ])
  })
})
