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

export const identityOrder: Array<{ roleId: Exclude<RoleId, 'villager'>; prompt: string }> = [
  { roleId: 'wolf', prompt: '请选择所有普通狼人的座位' },
  { roleId: 'seer', prompt: '请选择预言家的座位' },
  { roleId: 'witch', prompt: '请选择女巫的座位' },
  { roleId: 'hunter', prompt: '请选择猎人的座位' },
]

export const roleById = Object.fromEntries(
  demoBoard.roles.map((role) => [role.id, role]),
) as Record<RoleId, (typeof demoBoard.roles)[number]>
