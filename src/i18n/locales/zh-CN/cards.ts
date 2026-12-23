import type { DualCardId } from '@/domain/dualGame'
import type { CardLocaleEntry } from '@/i18n/types'

export const zhCNCards = {
  villager: {
    name: '平民',
    shortLabel: '民',
    summary: '没有主动技能的平民类别身份。',
    rulesText: '两张平民类别身份组合时构成金宝宝；资源和死亡状态仍按单张身份牌记录。',
  },
  wolf: {
    name: '普狼',
    shortLabel: '狼',
    summary: '生效时参与普通狼队行动，每夜由狼队选择一个目标。',
    rulesText: '只有当前生效的普狼身份参与共同睁眼；狼队可以主动空刀，行动目标锁定当前生效身份。发言时可以自爆：当前牌死亡，立即入夜。',
  },
  wolf_beauty: {
    name: '狼美人',
    shortLabel: '魅',
    summary: '参与狼队，每晚魅惑一名玩家，死亡时将其带走。',
    rulesText:
      '刀人后单独魅惑一名玩家，可以空魅，也可以选狼队友。她死亡时，带走该玩家当时生效的牌，与骑士决斗而死除外；被带走的猎人、狼王能否开枪由本局配置决定，默认不能。魅惑自己等于空魅。不能自刀或自爆。',
  },
  wolf_king: {
    name: '狼王',
    shortLabel: '王',
    summary: '参与狼队，并可能在符合条件的死亡后开枪。',
    rulesText: '开枪资源属于这张狼王身份；是否可开枪根据完整死亡原因集合与本局配置判断。',
  },
  hidden_wolf: {
    name: '隐狼',
    shortLabel: '隐',
    summary: '查验恒为好人；其余狼牌全部出局后获得带刀状态。',
    rulesText:
      '隐狼知道其它狼人但不参加普通狼刀；其它存活狼身份全部出局后获得带刀状态。学习结果只写入本身份状态，不改变真实卡牌 ID。',
  },
  seer: {
    name: '预言家',
    shortLabel: '预',
    summary: '查验目标当前锁定的生效身份。',
    rulesText:
      '查验目标以身份 ID 锁定；显示阵营或具体角色由本局配置决定。查验隐狼时阵营结果始终显示为好人。',
  },
  witch: {
    name: '女巫',
    shortLabel: '药',
    summary: '可使用解药和毒药处理锁定身份。',
    rulesText: '解药和毒药分别属于这张女巫身份实例；上下两张身份不共享资源。',
  },
  hunter: {
    name: '猎人',
    shortLabel: '猎',
    summary: '符合条件地死亡时可以选择开枪。',
    rulesText: '系统根据这张猎人身份的完整死亡原因集合判断资格；取得资格后仍可放弃。',
  },
  elder: {
    name: '禁言长老',
    shortLabel: '禁',
    summary: '夜间选择玩家作为次日禁言目标。',
    rulesText: '属于平民类别；不能连续两夜禁言同一玩家，其它目标限制保留为规则扩展点。',
  },
  crow: {
    name: '乌鸦',
    shortLabel: '鸦',
    summary: '夜间标记玩家以影响次日投票。',
    rulesText:
      '每夜暗中诅咒一名玩家，使其在下一个白天的放逐投票中额外增加一票；不能连续两夜诅咒同一玩家。',
  },
  gravedigger: {
    name: '守墓人',
    shortLabel: '墓',
    summary: '获知上一白天放逐身份的信息。',
    rulesText: '从第二夜起获知上一白天被放逐身份属于好人或狼人；具体展示边界仍等待规则补齐。',
  },
  sequence_prince: {
    name: '定序王子',
    shortLabel: '序',
    summary: '每局一次，在白天首次放逐投票后要求重新投票。',
    rulesText:
      '首次放逐投票结束后可翻牌，将流程退回该次投票前；重新投票前获得一次额外发言。每局限一次。',
  },
  bomb: {
    name: '炸弹人',
    shortLabel: '炸',
    summary: '被投票出局后，次日炸死所有投票给自己的玩家。',
    rulesText:
      '爆炸命中目标在次日白天当前生效的身份，并形成同一同时死亡组。被炸死的牌默认埋没死后技能，可在开局配置中改为保留。',
  },
  idiot: {
    name: '白痴',
    shortLabel: '痴',
    summary: '被投票出局时可翻牌免疫放逐，之后失去投票权。',
    rulesText:
      '翻牌后仍可发言但不能投票；因狼刀、毒药、枪击或其它非放逐原因死亡时不能发动。固定首板按平民类别处理。',
  },
  old_rogue: {
    name: '老流氓',
    shortLabel: '赖',
    summary: '免疫狼美人魅惑，受到毒杀或射杀后延迟死亡。',
    rulesText: '不受狼美人魅惑；被毒杀或射杀后分别进入中毒或负伤状态，到第二天发言结束后死亡。',
  },
} satisfies Record<DualCardId, CardLocaleEntry>
