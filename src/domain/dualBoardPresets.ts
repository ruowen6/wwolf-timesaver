import type { DualRoleId } from '@/domain/dualGame'

export interface DualBoardPreset {
  id: 'first-fixed-13'
  identityCount: number
  cardCounts: Record<DualRoleId, number>
}

/**
 * The first authoritative 13-card board described in the requirements document.
 * It is modeled separately from the legacy demo board until all of its role flows
 * are connected to the moderator state machine.
 */
export const firstDualBoardPreset: DualBoardPreset = {
  id: 'first-fixed-13',
  identityCount: 13,
  cardCounts: {
    villager: 0,
    wolf: 1,
    wolf_beauty: 0,
    wolf_king: 1,
    hidden_wolf: 1,
    seer: 1,
    witch: 1,
    hunter: 1,
    elder: 1,
    crow: 1,
    gravedigger: 1,
    sequence_prince: 1,
    bomb: 1,
    idiot: 1,
    old_rogue: 1,
  },
}

export const presetIdentityCount = (preset: DualBoardPreset): number =>
  Object.values(preset.cardCounts).reduce((sum, count) => sum + count, 0)
