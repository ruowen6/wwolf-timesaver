import type { DualRoleId } from '@/domain/dualGame'

export type DualNightStepKind =
  | 'target'
  | 'wolf-team'
  | 'resource-action'
  | 'status-check'
  | 'information'
  | 'registration'

export interface DualNightStepDefinition {
  id: string
  order: number
  roleIds: DualRoleId[]
  kind: DualNightStepKind
  firstNightOnly?: boolean
  startsAfterFirstNight?: boolean
  conditional?: 'hidden-wolf-carry' | 'precise-identity-information'
  /** The moderator prompt remains even if the active identity is dead, to avoid leaking information. */
  preservePromptWhenInactive: boolean
}

/** Optional library step inserted after the wolf team when Wolf Beauty is in this match. */
export const wolfBeautyNightStep: DualNightStepDefinition = {
  id: 'wolf-beauty-charm',
  order: 2.5,
  roleIds: ['wolf_beauty'],
  kind: 'target',
  preservePromptWhenInactive: true,
}

/** Authoritative order for the first fixed board; settlement is a separate final system step. */
export const firstDualBoardNightOrder: DualNightStepDefinition[] = [
  {
    id: 'elder',
    order: 1,
    roleIds: ['elder'],
    kind: 'target',
    preservePromptWhenInactive: true,
  },
  {
    id: 'wolf-team',
    order: 2,
    roleIds: ['wolf', 'wolf_king'],
    kind: 'wolf-team',
    preservePromptWhenInactive: true,
  },
  {
    id: 'hidden-wolf-action',
    order: 3,
    roleIds: ['hidden_wolf'],
    kind: 'wolf-team',
    conditional: 'hidden-wolf-carry',
    preservePromptWhenInactive: true,
  },
  {
    id: 'witch',
    order: 4,
    roleIds: ['witch'],
    kind: 'resource-action',
    preservePromptWhenInactive: true,
  },
  {
    id: 'hunter-status',
    order: 5,
    roleIds: ['hunter'],
    kind: 'status-check',
    preservePromptWhenInactive: true,
  },
  {
    id: 'wolf-king-status',
    order: 6,
    roleIds: ['wolf_king'],
    kind: 'status-check',
    preservePromptWhenInactive: true,
  },
  {
    id: 'crow',
    order: 7,
    roleIds: ['crow'],
    kind: 'target',
    preservePromptWhenInactive: true,
  },
  {
    id: 'gravedigger',
    order: 8,
    roleIds: ['gravedigger'],
    kind: 'information',
    startsAfterFirstNight: true,
    preservePromptWhenInactive: true,
  },
  ...(['sequence_prince', 'bomb', 'idiot', 'old_rogue'] as const).map(
    (roleId, index): DualNightStepDefinition => ({
      id: roleId,
      order: 9 + index,
      roleIds: [roleId],
      kind: 'registration',
      firstNightOnly: true,
      preservePromptWhenInactive: true,
    }),
  ),
  {
    id: 'hidden-wolf-learn',
    order: 13,
    roleIds: ['hidden_wolf'],
    kind: 'target',
    conditional: 'precise-identity-information',
    preservePromptWhenInactive: true,
  },
  {
    id: 'seer',
    order: 14,
    roleIds: ['seer'],
    kind: 'target',
    preservePromptWhenInactive: true,
  },
]
