import type { DualGameConfig, DualRoleId, DualSeatAssignment } from '@/domain/dualGame'
import { dualRoleOrder } from '@/domain/dualCards'

export const defaultDualConfig: DualGameConfig = {
  schemaVersion: 1,
  rulesetId: 'dual-first-13',
  boardPresetId: null,
  participantCount: 7,
  seatCount: 6,
  identityCount: 13,
  cardCounts: {
    villager: 7,
    wolf: 2,
    wolf_beauty: 0,
    wolf_king: 0,
    hidden_wolf: 0,
    seer: 1,
    witch: 1,
    hunter: 1,
    elder: 1,
    crow: 0,
    gravedigger: 0,
    sequence_prince: 0,
    bomb: 0,
    idiot: 0,
    old_rogue: 0,
  },
  variants: {
    goldBabyLimit: 2,
    wolfPiercing: false,
    seerRevealsRole: false,
    rolePriorityEnabled: false,
    rolePriority: [...dualRoleOrder],
    witchFirstNightSelfSave: true,
    witchLaterSelfSave: false,
    witchCanUseBothPotions: false,
    bombBeforeDawnShots: false,
    bombDeathAllowsSkills: false,
    sheriffElection: true,
    sheriffSpeechesWhenAllRun: true,
    laterNightPoisonAllowsShot: false,
    silenceCarriesOver: true,
    wolfBeautyMayRepeatCharm: true,
    charmDeathAllowsShot: false,
  },
}

export const defaultDualAssignments: Record<number, DualSeatAssignment> = {
  2: { upper: 'wolf', lower: 'villager' },
  3: { upper: 'seer', lower: 'wolf' },
  4: { upper: 'witch', lower: 'villager' },
  5: { upper: 'hunter', lower: 'villager' },
  6: { upper: 'villager', lower: 'elder' },
  7: { upper: 'villager', lower: 'villager' },
}

export const defaultDualModeratorRole: DualRoleId = 'villager'
