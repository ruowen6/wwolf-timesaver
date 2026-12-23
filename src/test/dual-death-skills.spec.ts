import { describe, expect, it } from 'vitest'
import {
  canSkipShot,
  canTriggerShotSkill,
  legalShotTargetKeys,
} from '@/domain/dualDeathSkills'

const canShoot = (
  skill: 'hunter' | 'wolf-king' | 'white-wolf-king',
  causes: Parameters<typeof canTriggerShotSkill>[0]['causes'],
  overrides: Partial<Parameters<typeof canTriggerShotSkill>[0]> = {},
) =>
  canTriggerShotSkill({
    skill,
    causes,
    bombAllowsShot: false,
    charmAllowsShot: false,
    adminAllowsShot: null,
    ...overrides,
  })

describe('枪械死亡技能资格', () => {
  it('猎人和狼王被狼刀或放逐时可以开枪', () => {
    expect(canShoot('hunter', ['wolf-attack'])).toBe(true)
    expect(canShoot('wolf-king', ['exile'])).toBe(true)
  })

  it('复合死因只要包含毒药就不能开枪', () => {
    expect(canShoot('hunter', ['wolf-attack', 'poison'])).toBe(false)
    expect(canShoot('wolf-king', ['exile', 'poison'])).toBe(false)
  })

  it('炸弹死亡按照本局配置决定是否开枪', () => {
    expect(canShoot('hunter', ['bomb'], { bombAllowsShot: false })).toBe(false)
    expect(canShoot('hunter', ['bomb'], { bombAllowsShot: true })).toBe(true)
  })

  it('枪击死亡继续连锁，魅惑死亡按本局配置决定，中毒始终禁枪', () => {
    expect(canShoot('wolf-king', ['shot'])).toBe(true)
    for (const skill of ['hunter', 'wolf-king'] as const) {
      expect(canShoot(skill, ['charm'])).toBe(false)
      expect(canShoot(skill, ['wolf-attack', 'charm'])).toBe(false)
      expect(canShoot(skill, ['charm'], { charmAllowsShot: true })).toBe(true)
      expect(canShoot(skill, ['poison', 'charm'], { charmAllowsShot: true })).toBe(false)
    }
    expect(canShoot('white-wolf-king', ['charm'], { charmAllowsShot: true })).toBe(false)
  })

  it('骑士决斗禁用狼王死亡技能', () => {
    expect(canShoot('wolf-king', ['knight-duel'])).toBe(false)
  })

  it('白狼王只能通过自爆开枪', () => {
    expect(canShoot('white-wolf-king', ['self-explode'])).toBe(true)
    expect(canShoot('white-wolf-king', ['wolf-attack'])).toBe(false)
    expect(canShoot('hunter', ['self-explode'])).toBe(false)
  })

  it('Super Admin 强制死亡使用当次明确选择', () => {
    expect(canShoot('hunter', ['admin-forced'], { adminAllowsShot: true })).toBe(true)
    expect(canShoot('hunter', ['admin-forced'], { adminAllowsShot: false })).toBe(false)
    expect(canShoot('hunter', ['admin-forced'], { adminAllowsShot: null })).toBe(false)
  })

  it('允许放弃开枪，且只能选择当前生效身份', () => {
    expect(canSkipShot).toBe(true)
    expect(
      legalShotTargetKeys([
        { identityKey: '2:upper', lifecycle: 'active' },
        { identityKey: '2:lower', lifecycle: 'dormant' },
        { identityKey: '3:upper', lifecycle: 'pending-death' },
        { identityKey: '4:lower', lifecycle: 'dead' },
      ]),
    ).toEqual(['2:upper'])
  })
})
