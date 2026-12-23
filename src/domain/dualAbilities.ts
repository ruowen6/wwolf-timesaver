import type { DualAbilityId } from '@/domain/dualGame'

export interface DualAbilityDefinition {
  id: DualAbilityId
  trigger: 'night-action' | 'speech' | 'death' | 'passive'
  targetPolicyId: string | null
  resolverId: string
}

export const dualAbilityRegistry = {
  'wolf-team-action': {
    id: 'wolf-team-action',
    trigger: 'night-action',
    targetPolicyId: 'all-active-identities',
    resolverId: 'resolve-wolf-team-action',
  },
  'self-explode': {
    id: 'self-explode',
    trigger: 'speech',
    targetPolicyId: null,
    resolverId: 'resolve-self-explode',
  },
  'hidden-wolf-action': {
    id: 'hidden-wolf-action',
    trigger: 'night-action',
    targetPolicyId: 'all-active-identities',
    resolverId: 'resolve-hidden-wolf-action',
  },
  'hidden-wolf-learn-role': {
    id: 'hidden-wolf-learn-role',
    trigger: 'night-action',
    targetPolicyId: 'all-active-identities',
    resolverId: 'record-hidden-wolf-learned-role',
  },
  'wolf-beauty-charm': {
    id: 'wolf-beauty-charm',
    trigger: 'night-action',
    targetPolicyId: 'all-active-identities',
    resolverId: 'record-wolf-beauty-charm',
  },
  'wolf-beauty-death': {
    id: 'wolf-beauty-death',
    trigger: 'death',
    targetPolicyId: null,
    resolverId: 'resolve-wolf-beauty-linked-death',
  },
  'seer-inspection': {
    id: 'seer-inspection',
    trigger: 'night-action',
    targetPolicyId: 'all-active-identities',
    resolverId: 'resolve-seer-inspection',
  },
  'witch-potions': {
    id: 'witch-potions',
    trigger: 'night-action',
    targetPolicyId: 'witch-potion-targets',
    resolverId: 'resolve-witch-potions',
  },
  'death-shot': {
    id: 'death-shot',
    trigger: 'death',
    targetPolicyId: 'all-active-identities',
    resolverId: 'resolve-death-shot',
  },
  'elder-silence': {
    id: 'elder-silence',
    trigger: 'night-action',
    targetPolicyId: 'eligible-players',
    resolverId: 'resolve-elder-silence',
  },
  'crow-vote-mark': {
    id: 'crow-vote-mark',
    trigger: 'night-action',
    targetPolicyId: 'eligible-players',
    resolverId: 'resolve-crow-vote-mark',
  },
  'gravedigger-inspection': {
    id: 'gravedigger-inspection',
    trigger: 'night-action',
    targetPolicyId: null,
    resolverId: 'resolve-gravedigger-inspection',
  },
  'sequence-prince-passive': {
    id: 'sequence-prince-passive',
    trigger: 'passive',
    targetPolicyId: null,
    resolverId: 'resolve-sequence-prince-passive',
  },
  'bomb-death': {
    id: 'bomb-death',
    trigger: 'death',
    targetPolicyId: null,
    resolverId: 'resolve-bomb-death',
  },
  'idiot-passive': {
    id: 'idiot-passive',
    trigger: 'passive',
    targetPolicyId: null,
    resolverId: 'resolve-idiot-passive',
  },
  'old-rogue-passive': {
    id: 'old-rogue-passive',
    trigger: 'passive',
    targetPolicyId: null,
    resolverId: 'resolve-old-rogue-passive',
  },
} satisfies Record<DualAbilityId, DualAbilityDefinition>
