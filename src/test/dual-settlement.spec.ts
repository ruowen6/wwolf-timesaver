import { describe, expect, it } from 'vitest'
import {
  acceptSettlementCandidate,
  closeSettlementWindow,
  continueSettlementAfterCandidate,
  createSettlementWindow,
  preventSettlementEffect,
  queueSettlementEffect,
  resolveNextSettlementEffect,
} from '@/domain/dualSettlement'

const noCandidate = () => null

describe('双身份结算窗口内核', () => {
  it('同一身份被多个效果命中时聚合死因，只转换一次生命周期', () => {
    let window = createSettlementWindow('night-1', 'night')
    window = queueSettlementEffect(window, {
      id: 'wolf-effect',
      type: 'wolf-attack',
      sourceIdentityKeys: ['2:upper'],
      targetIdentityKeys: ['7:upper'],
      resourceConsumptions: [],
    })
    window = queueSettlementEffect(window, {
      id: 'poison-effect',
      type: 'poison',
      sourceIdentityKeys: ['4:upper'],
      targetIdentityKeys: ['7:upper'],
      resourceConsumptions: [{ identityKey: '4:upper', resource: 'poison', amount: 1 }],
    })

    const wolfResolution = resolveNextSettlementEffect(window, noCandidate)
    expect(wolfResolution.transitionedIdentityKeys).toEqual(['7:upper'])
    expect(wolfResolution.window.pendingDeaths[0]?.causes).toEqual(['wolf-attack'])

    const poisonResolution = resolveNextSettlementEffect(wolfResolution.window, noCandidate)
    expect(poisonResolution.transitionedIdentityKeys).toEqual([])
    expect(poisonResolution.window.pendingDeaths).toEqual([
      expect.objectContaining({
        identityKey: '7:upper',
        causes: ['wolf-attack', 'poison'],
        sourceEffectIds: ['wolf-effect', 'poison-effect'],
      }),
    ])
    expect(poisonResolution.window.deathGroups).toHaveLength(1)
    expect(poisonResolution.window.status).toBe('awaiting-close')

    const closed = closeSettlementWindow(poisonResolution.window)
    expect(closed.status).toBe('closed')
    expect(closed.closedIdentityKeys).toEqual(['7:upper'])
  })

  it('解药阻止锁定的狼刀效果，并且不会改动后续毒药目标', () => {
    let window = createSettlementWindow('night-2', 'night')
    window = queueSettlementEffect(window, {
      id: 'wolf-effect',
      type: 'wolf-attack',
      sourceIdentityKeys: ['2:upper'],
      targetIdentityKeys: ['7:upper'],
      resourceConsumptions: [],
    })
    window = queueSettlementEffect(window, {
      id: 'antidote-effect',
      type: 'antidote',
      sourceIdentityKeys: ['4:upper'],
      targetIdentityKeys: ['7:upper'],
      resourceConsumptions: [{ identityKey: '4:upper', resource: 'antidote', amount: 1 }],
    })
    window = preventSettlementEffect(window, 'wolf-effect', 'antidote-effect')
    window = queueSettlementEffect(window, {
      id: 'poison-effect',
      type: 'poison',
      sourceIdentityKeys: ['4:upper'],
      targetIdentityKeys: ['6:upper'],
      resourceConsumptions: [{ identityKey: '4:upper', resource: 'poison', amount: 1 }],
    })

    const wolfResolution = resolveNextSettlementEffect(window, noCandidate)
    expect(wolfResolution.effect?.status).toBe('prevented')
    expect(wolfResolution.window.pendingDeaths).toEqual([])

    const antidoteResolution = resolveNextSettlementEffect(wolfResolution.window, noCandidate)
    const poisonResolution = resolveNextSettlementEffect(antidoteResolution.window, noCandidate)
    expect(poisonResolution.window.pendingDeaths.map((death) => death.identityKey)).toEqual([
      '6:upper',
    ])
  })

  it('候选胜负会暂停队列；继续或接受均由上帝明确决定', () => {
    let window = createSettlementWindow('night-3', 'night')
    window = queueSettlementEffect(window, {
      id: 'wolf-effect',
      type: 'wolf-attack',
      sourceIdentityKeys: ['2:upper'],
      targetIdentityKeys: ['7:lower'],
      resourceConsumptions: [],
    })
    window = queueSettlementEffect(window, {
      id: 'poison-effect',
      type: 'poison',
      sourceIdentityKeys: ['4:upper'],
      targetIdentityKeys: ['2:upper'],
      resourceConsumptions: [{ identityKey: '4:upper', resource: 'poison', amount: 1 }],
    })

    const candidateResolution = resolveNextSettlementEffect(window, () => ({
      winner: 'wolf',
      reason: { code: 'all-gold-babies-dead', effectType: 'wolf-attack' },
    }))
    expect(candidateResolution.window.status).toBe('candidate-decision')
    expect(candidateResolution.window.effects[1]?.status).toBe('queued')

    const continued = continueSettlementAfterCandidate(candidateResolution.window)
    expect(continued.victoryCandidates[0]?.decision).toBe('continued')
    expect(continued.effects[1]?.status).toBe('queued')

    const accepted = acceptSettlementCandidate(candidateResolution.window)
    expect(accepted.victoryCandidates[0]?.decision).toBe('accepted')
    expect(accepted.effects[1]?.status).toBe('skipped')
    expect(accepted.closedIdentityKeys).toEqual(['7:lower'])
  })
})
