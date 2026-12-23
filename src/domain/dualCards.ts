import type {
  DualCamp,
  DualCardDefinition,
  DualCardInstance,
  DualRoleCategory,
  DualRoleId,
} from '@/domain/dualGame'

/**
 * Confirmed card metadata only. Rules that are still being discussed stay out of this catalog.
 * In particular, gold-baby eligibility is derived exclusively from `category === 'civilian'`.
 */
export const dualCards: DualCardDefinition[] = [
  {
    id: 'wolf',
    camp: 'wolf',
    defaultCategory: 'wolf',
    abilityIds: ['wolf-team-action', 'self-explode'],
    resourceSpecs: [],
    tags: ['wolf-team'],
  },
  {
    id: 'seer',
    camp: 'good',
    defaultCategory: 'divine',
    abilityIds: ['seer-inspection'],
    resourceSpecs: [],
    tags: ['night-action'],
  },
  {
    id: 'wolf_beauty',
    camp: 'wolf',
    defaultCategory: 'wolf',
    abilityIds: ['wolf-team-action', 'wolf-beauty-charm', 'wolf-beauty-death'],
    resourceSpecs: [],
    tags: ['wolf-team', 'death-trigger-pending-definition'],
  },
  {
    id: 'wolf_king',
    camp: 'wolf',
    defaultCategory: 'wolf',
    abilityIds: ['wolf-team-action', 'death-shot'],
    resourceSpecs: [{ id: 'shot', initial: 1 }],
    tags: ['wolf-team', 'night-status-check'],
  },
  {
    id: 'hidden_wolf',
    camp: 'wolf',
    defaultCategory: 'wolf',
    abilityIds: ['hidden-wolf-action', 'hidden-wolf-learn-role'],
    resourceSpecs: [],
    tags: ['isolated-wolf-wake'],
  },
  {
    id: 'witch',
    camp: 'good',
    defaultCategory: 'divine',
    abilityIds: ['witch-potions'],
    resourceSpecs: [
      { id: 'antidote', initial: 1 },
      { id: 'poison', initial: 1 },
    ],
    tags: ['night-action'],
  },
  {
    id: 'hunter',
    camp: 'good',
    defaultCategory: 'divine',
    abilityIds: ['death-shot'],
    resourceSpecs: [{ id: 'shot', initial: 1 }],
    tags: ['night-status-check'],
  },
  {
    id: 'elder',
    camp: 'good',
    defaultCategory: 'civilian',
    abilityIds: ['elder-silence'],
    resourceSpecs: [],
    tags: ['night-action'],
  },
  {
    id: 'crow',
    camp: 'good',
    defaultCategory: 'civilian',
    abilityIds: ['crow-vote-mark'],
    resourceSpecs: [],
    tags: ['night-action'],
  },
  {
    id: 'gravedigger',
    camp: 'good',
    defaultCategory: 'civilian',
    abilityIds: ['gravedigger-inspection'],
    resourceSpecs: [],
    tags: ['starts-after-first-night'],
  },
  {
    id: 'sequence_prince',
    camp: 'good',
    defaultCategory: 'civilian',
    abilityIds: ['sequence-prince-passive'],
    resourceSpecs: [],
    tags: ['first-night-registration'],
  },
  {
    id: 'bomb',
    camp: 'good',
    defaultCategory: 'civilian',
    abilityIds: ['bomb-death'],
    resourceSpecs: [],
    tags: ['death-trigger', 'first-night-registration'],
  },
  {
    id: 'idiot',
    camp: 'good',
    defaultCategory: 'civilian',
    allowedCategories: ['civilian', 'divine'],
    abilityIds: ['idiot-passive'],
    resourceSpecs: [],
    tags: ['first-night-registration'],
  },
  {
    id: 'old_rogue',
    camp: 'good',
    defaultCategory: 'civilian',
    abilityIds: ['old-rogue-passive'],
    resourceSpecs: [],
    tags: ['first-night-registration'],
  },
  {
    id: 'villager',
    camp: 'good',
    defaultCategory: 'civilian',
    abilityIds: [],
    resourceSpecs: [],
    tags: ['no-active-ability'],
  },
]

export const dualCardById = Object.fromEntries(dualCards.map((card) => [card.id, card])) as Record<
  DualRoleId,
  DualCardDefinition
>

// Compatibility exports for rule code that still uses “role” terminology.
export const dualRoles = dualCards
export const dualRoleById = dualCardById

export const dualRoleOrder: DualRoleId[] = [
  'elder',
  'wolf_king',
  'wolf',
  'hidden_wolf',
  'witch',
  'hunter',
  'crow',
  'gravedigger',
  'sequence_prince',
  'bomb',
  'idiot',
  'old_rogue',
  'seer',
  'wolf_beauty',
  'villager',
]

export const dualWolfRoleIds: DualRoleId[] = ['wolf', 'wolf_beauty', 'wolf_king']

/** Wolves that join the ordinary wolf-team wake-up. Hidden wolf has its own step. */
export const dualVisibleWolfRoleIds: DualRoleId[] = ['wolf', 'wolf_beauty', 'wolf_king']

export const dualAllWolfRoleIds: DualRoleId[] = [...dualVisibleWolfRoleIds, 'hidden_wolf']

export const dualRoleGroupDefinitions: Array<{
  id: 'wolf' | 'god' | 'civilian'
  roleIds: DualRoleId[]
  defaultOpen: boolean
}> = [
  {
    id: 'wolf',
    roleIds: [...dualWolfRoleIds, 'hidden_wolf'],
    defaultOpen: true,
  },
  {
    id: 'god',
    roleIds: ['seer', 'witch', 'hunter'],
    defaultOpen: true,
  },
  {
    id: 'civilian',
    roleIds: [
      'elder',
      'crow',
      'gravedigger',
      'sequence_prince',
      'bomb',
      'idiot',
      'old_rogue',
      'villager',
    ],
    defaultOpen: false,
  },
]

export const cardCategory = (roleId: DualRoleId): DualRoleCategory =>
  dualCardById[roleId].defaultCategory

export const isCivilianCard = (roleId: DualRoleId): boolean => cardCategory(roleId) === 'civilian'

/** Cards that may act when they die: hunter, wolf king and wolf beauty. */
export const cardHasDeathSkill = (roleId: DualRoleId): boolean =>
  dualCardById[roleId].abilityIds.some(
    (abilityId) => abilityId === 'death-shot' || abilityId === 'wolf-beauty-death',
  )

/** Only cards with this ability may self-explode; most special wolves cannot. */
export const cardCanSelfExplode = (roleId: DualRoleId): boolean =>
  dualCardById[roleId].abilityIds.includes('self-explode')

export const isGoldBabyCombination = (
  upperRoleId: DualRoleId | null,
  lowerRoleId: DualRoleId | null,
): boolean =>
  Boolean(upperRoleId && lowerRoleId && isCivilianCard(upperRoleId) && isCivilianCard(lowerRoleId))

export const deriveHolderCamp = (roleIds: Array<DualRoleId | null>): DualCamp =>
  roleIds.some((roleId) => roleId && dualCardById[roleId].camp === 'wolf') ? 'wolf' : 'good'

export const applyHiddenWolfLearnedRole = (
  instance: DualCardInstance,
  learnedRoleId: DualRoleId,
): DualCardInstance => {
  if (instance.definitionId !== 'hidden_wolf') return instance
  return {
    ...instance,
    statuses: [
      ...instance.statuses.filter((status) => status.type !== 'hidden-wolf-learned-role'),
      { type: 'hidden-wolf-learned-role', learnedRoleId },
    ],
  }
}
