import type {
  DualGameConfig,
  DualRoleDefinition,
  DualRoleId,
  DualSeatAssignment,
} from '@/domain/dualGame'

export const dualRoleOrder: DualRoleId[] = [
  'wolf',
  'wolf_beauty',
  'wolf_king',
  'seer',
  'witch',
  'hunter',
  'elder',
  'villager',
]

export const dualRoles: DualRoleDefinition[] = [
  {
    id: 'wolf',
    name: '狼人',
    symbol: '狼',
    camp: 'wolf',
    category: 'wolf',
    description: '生效时夜间参与狼队行动；位于下牌时不睁眼。',
  },
  {
    id: 'seer',
    name: '预言家',
    symbol: '预',
    camp: 'good',
    category: 'divine',
    description: '查验目标当前生效牌的阵营，或按配置查看具体身份。',
  },
  {
    id: 'wolf_beauty',
    name: '狼美人',
    symbol: '魅',
    camp: 'wolf',
    category: 'wolf',
    description: '与狼人共同睁眼；连带技能细则待规则定稿。',
  },
  {
    id: 'wolf_king',
    name: '狼王',
    symbol: '王',
    camp: 'wolf',
    category: 'wolf',
    description: '与狼人共同睁眼；开枪与带刀条件待规则定稿。',
  },
  {
    id: 'witch',
    name: '女巫',
    symbol: '药',
    camp: 'good',
    category: 'divine',
    description: 'Mock 中各持一瓶解药和毒药，效果作用于当前生效牌。',
  },
  {
    id: 'hunter',
    name: '猎人',
    symbol: '猎',
    camp: 'good',
    category: 'divine',
    description: '身份可登记；死亡开枪细则尚未定稿，本 Mock 不自动结算。',
  },
  {
    id: 'elder',
    name: '禁言长老',
    symbol: '禁',
    camp: 'good',
    category: 'civilian',
    description: '按已填规则暂归平民类别；技能细则待补充。',
  },
  {
    id: 'villager',
    name: '平民',
    symbol: '民',
    camp: 'good',
    category: 'civilian',
    description: '无主动技能；两张平民类别身份组成金宝宝。',
  },
]

export const dualRoleById = Object.fromEntries(dualRoles.map((role) => [role.id, role])) as Record<
  DualRoleId,
  DualRoleDefinition
>

export const defaultDualConfig: DualGameConfig = {
  participantCount: 7,
  seatCount: 6,
  identityCount: 13,
  roleCounts: {
    villager: 7,
    wolf: 2,
    wolf_beauty: 0,
    wolf_king: 0,
    seer: 1,
    witch: 1,
    hunter: 1,
    elder: 1,
  },
  rules: {
    goldBabyLimit: 2,
    wolfPiercing: false,
    seerRevealsRole: false,
    rolePriorityEnabled: false,
    rolePriority: [...dualRoleOrder],
    witchFirstNightSelfSave: true,
    witchLaterSelfSave: false,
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

export const dualWolfRoleIds: DualRoleId[] = ['wolf', 'wolf_beauty', 'wolf_king']

export const dualRoleGroups: Array<{
  id: 'wolf' | 'god' | 'civilian'
  name: string
  description: string
  roleIds: DualRoleId[]
  defaultOpen: boolean
}> = [
  {
    id: 'wolf',
    name: '狼人阵营',
    description: '首次共同睁眼时逐类登记，再选择狼刀目标',
    roleIds: dualWolfRoleIds,
    defaultOpen: true,
  },
  {
    id: 'god',
    name: '神职阵营',
    description: '登记后原地继续查验、用药或确认技能',
    roleIds: ['seer', 'witch', 'hunter'],
    defaultOpen: true,
  },
  {
    id: 'civilian',
    name: '平民阵营',
    description: '两个平民类别身份组成金宝宝',
    roleIds: ['elder', 'villager'],
    defaultOpen: false,
  },
]
