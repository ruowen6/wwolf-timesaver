import type { DemoBoard, LocalRules, RoleId } from '@/domain/game'

export const demoBoard: DemoBoard = {
  id: 'demo-nine-seer-witch-hunter',
  name: '9 人预女猎',
  playerCount: 9,
  description: '一块用于 Phase 1 主持体验验收的固定演示板。',
  roles: [
    {
      id: 'wolf',
      name: '普通狼人',
      camp: 'wolf',
      count: 3,
      symbol: 'W',
      description: '夜晚共同选择袭击目标。',
    },
    {
      id: 'seer',
      name: '预言家',
      camp: 'good',
      count: 1,
      symbol: 'P',
      description: '夜晚查验一名玩家的阵营。',
    },
    {
      id: 'witch',
      name: '女巫',
      camp: 'good',
      count: 1,
      symbol: 'M',
      description: '拥有一瓶解药和一瓶毒药。',
    },
    {
      id: 'hunter',
      name: '猎人',
      camp: 'good',
      count: 1,
      symbol: 'H',
      description: '特定离场方式下可发动技能。',
    },
    {
      id: 'villager',
      name: '村民',
      camp: 'good',
      count: 3,
      symbol: 'V',
      description: '通过白天讨论寻找狼人。',
    },
  ],
}

export const defaultDemoRules: LocalRules = {
  witchFirstNightSelfSave: true,
  witchLaterSelfSave: false,
  witchDoublePotion: false,
  hunterCanShootWhenPoisoned: false,
  victoryMode: 'edge',
}

export const defaultRoleCounts = Object.fromEntries(
  demoBoard.roles.map((role) => [role.id, role.count]),
) as Record<RoleId, number>

export const roleLibraryGroups: Array<{
  id: 'wolf' | 'god' | 'villager'
  name: string
  description: string
  roleIds: RoleId[]
  defaultOpen: boolean
}> = [
  {
    id: 'wolf',
    name: '狼人阵营',
    description: '夜间共同睁眼并选择袭击目标',
    roleIds: ['wolf'],
    defaultOpen: true,
  },
  {
    id: 'god',
    name: '神职阵营',
    description: '拥有查验、药剂或离场技能',
    roleIds: ['seer', 'witch', 'hunter'],
    defaultOpen: true,
  },
  {
    id: 'villager',
    name: '村民阵营',
    description: '依靠发言与投票寻找狼人',
    roleIds: ['villager'],
    defaultOpen: false,
  },
]

export const roleCountLimits: Record<RoleId, number> = {
  wolf: 15,
  seer: 1,
  witch: 1,
  hunter: 1,
  villager: 15,
}

export const identityOrder: Array<{ roleId: Exclude<RoleId, 'villager'>; prompt: string }> = [
  { roleId: 'wolf', prompt: '请选择所有普通狼人的座位' },
  { roleId: 'seer', prompt: '请选择预言家的座位' },
  { roleId: 'witch', prompt: '请选择女巫的座位' },
  { roleId: 'hunter', prompt: '请选择猎人的座位' },
]

export const roleById = Object.fromEntries(
  demoBoard.roles.map((role) => [role.id, role]),
) as Record<RoleId, (typeof demoBoard.roles)[number]>
