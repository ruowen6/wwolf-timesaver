import { describe, expect, it } from 'vitest'
import { dualCardById } from '@/domain/dualCards'
import type { DualGameEvent } from '@/domain/dualEvents'
import { confirmMatchVariants, dualCardIds } from '@/domain/dualGame'
import { localeMessages, renderGameEvent } from '@/i18n'

describe('双身份本地化与结构化存档', () => {
  it('每张卡牌在中英文中都有名称、摘要和规则说明', () => {
    for (const cardId of dualCardIds) {
      for (const locale of ['zh-CN', 'en'] as const) {
        const message = localeMessages[locale].cards[cardId]
        expect(message.name).not.toBe('')
        expect(message.summary).not.toBe('')
        expect(message.rulesText).not.toBe('')
      }
    }
  })

  it('卡牌领域定义不保存展示名称、描述或中文主持词', () => {
    const serializedDefinitions = JSON.stringify(dualCardById)

    expect(serializedDefinitions).not.toMatch(/[\u3400-\u9fff]/u)
    expect(serializedDefinitions).not.toContain('"name"')
    expect(serializedDefinitions).not.toContain('"description"')
  })

  it('同一个结构化事件可切换语言重绘且事件数据保持不变', () => {
    const event: DualGameEvent = {
      id: 'event-1',
      round: 1,
      phase: 'night',
      createdOrder: 1,
      type: 'wolf-targeted',
      payload: {
        actorIdentityIds: ['2:upper'],
        targetIdentityId: '7:upper',
        effectId: 'effect-1',
        settlementWindowId: 'window-1',
      },
    }
    const before = JSON.stringify(event)
    const context = {
      identityLabel: (id: string) => id,
      formatList: (items: string[]) => items.join(', '),
    }

    const zh = renderGameEvent(event, 'zh-CN', context)
    const en = renderGameEvent(event, 'en', context)

    expect(zh.detail).toContain('选择击杀')
    expect(en.detail).toContain('chose to attack')
    expect(JSON.stringify(event)).toBe(before)
  })

  it('事件快照仅保存稳定 type、payload 和身份 ID', () => {
    const event: DualGameEvent = {
      id: 'event-2',
      round: 1,
      phase: 'night',
      createdOrder: 2,
      type: 'poison-used',
      payload: {
        actorIdentityIds: ['4:upper'],
        targetIdentityId: '7:upper',
        resourceConsumptions: [{ identityId: '4:upper', resourceId: 'poison', amount: 1 }],
        effectId: 'effect-2',
        settlementWindowId: 'window-1',
      },
    }
    const snapshot = JSON.parse(JSON.stringify({ events: [event] })) as {
      events: Array<Record<string, unknown>>
    }

    expect(snapshot.events[0]).toMatchObject({
      type: 'poison-used',
      payload: expect.objectContaining({ targetIdentityId: '7:upper' }),
    })
    expect(snapshot.events[0]).not.toHaveProperty('label')
    expect(snapshot.events[0]).not.toHaveProperty('detail')
  })

  it('炸弹死亡开枪规则未选择时不能确认本局配置', () => {
    expect(() =>
      confirmMatchVariants({
        goldBabyLimit: 2,
        wolfPiercing: false,
        seerRevealsRole: false,
        rolePriorityEnabled: false,
        rolePriority: [...dualCardIds],
        witchFirstNightSelfSave: true,
        witchLaterSelfSave: false,
        witchCanUseBothPotions: false,
        bombBeforeDawnShots: false,
        bombDeathAllowsSkills: null,
        sheriffElection: true,
        sheriffSpeechesWhenAllRun: true,
        laterNightPoisonAllowsShot: false,
        silenceCarriesOver: true,
        wolfBeautyMayRepeatCharm: true,
        charmDeathAllowsShot: false,
      }),
    ).toThrow(/bombDeathAllowsSkills/)
  })
})
