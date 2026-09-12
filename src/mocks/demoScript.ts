import type { DemoStep } from '@/domain/game'

export interface DemoStepContent {
  id: DemoStep
  phase: 'night' | 'day'
  eyebrow: string
  title: string
  prompt: string
  instruction: string
  canSkip?: boolean
}

export const demoSteps: DemoStepContent[] = [
  {
    id: 'night-intro',
    phase: 'night',
    eyebrow: '第一夜 · 准备',
    title: '天黑请闭眼',
    prompt: '请确认所有玩家已经闭眼。角色第一次睁眼时，我们同步登记身份。',
    instruction: '无需提前登记；环顾一圈，确认没有玩家仍在看牌。',
  },
  {
    id: 'wolves',
    phase: 'night',
    eyebrow: '第一夜 · 狼人',
    title: '狼人请睁眼',
    prompt: '狼人请确认同伴，并选择今晚要袭击的玩家。',
    instruction: '点选 1 个存活座位，确认后请狼人闭眼。',
  },
  {
    id: 'seer',
    phase: 'night',
    eyebrow: '第一夜 · 预言家',
    title: '预言家请睁眼',
    prompt: '请选择你今晚要查验的玩家。',
    instruction: '点选 1 个存活座位，结果会先保持遮罩。',
  },
  {
    id: 'seer-result',
    phase: 'night',
    eyebrow: '第一夜 · 私密结果',
    title: '请向预言家示意',
    prompt: '只在确认四周安全后查看查验结果。',
    instruction: '查看后立即重新遮罩，再请预言家闭眼。',
  },
  {
    id: 'witch-info',
    phase: 'night',
    eyebrow: '第一夜 · 女巫',
    title: '女巫请睁眼',
    prompt: '昨夜被狼人袭击的是下方座位。请只向女巫示意。',
    instruction: '确认信息后进入解药选择。',
  },
  {
    id: 'witch-antidote',
    phase: 'night',
    eyebrow: '第一夜 · 解药',
    title: '是否使用解药？',
    prompt: '你有一瓶解药，要救这名玩家吗？',
    instruction: '这是演示选择，不会执行正式规则结算。',
    canSkip: true,
  },
  {
    id: 'witch-poison',
    phase: 'night',
    eyebrow: '第一夜 · 毒药',
    title: '是否使用毒药？',
    prompt: '你有一瓶毒药，要毒杀一名玩家吗？',
    instruction: '选择“不使用”，或点选 1 个存活座位。',
    canSkip: true,
  },
  {
    id: 'hunter-check',
    phase: 'night',
    eyebrow: '第一夜 · 猎人',
    title: '猎人请睁眼',
    prompt: '请登记猎人座位，并确认今晚的技能状态手势。',
    instruction: '当前原型只同步身份，不执行正式开枪资格判断。',
  },
  {
    id: 'night-resolve',
    phase: 'night',
    eyebrow: '第一夜 · 演示结算',
    title: '所有人请闭眼',
    prompt: '夜间行动已经记录。现在进行模拟结算。',
    instruction: '结果由固定演示脚本生成，并非正式规则引擎。',
  },
  {
    id: 'dawn',
    phase: 'day',
    eyebrow: '第一天 · 天亮',
    title: '天亮了，请睁眼',
    prompt: '请按屏幕结果，向全场公布昨夜信息。',
    instruction: '不公开死者身份，也不说明死亡原因。',
  },
  {
    id: 'day-exile',
    phase: 'day',
    eyebrow: '第一天 · 放逐',
    title: '记录最终放逐',
    prompt: '线下发言与投票完成后，选择最终被放逐的玩家。',
    instruction: '本原型只记录最终结果，不进行逐票统计。',
  },
  {
    id: 'day-result',
    phase: 'day',
    eyebrow: '第一天 · 已记录',
    title: '放逐结果已确认',
    prompt: '白天记录完成。可以预览下一夜，或结束本次演示。',
    instruction: '演示结果不会执行正式胜负判断。',
  },
  {
    id: 'next-night',
    phase: 'night',
    eyebrow: '第二夜 · 预览',
    title: '流程已衔接到下一夜',
    prompt: '真实版本会根据存活角色、技能与规则计算下一步。',
    instruction: 'Phase 1 到这里完成闭环，现在查看演示摘要。',
  },
]

export const getDemoStep = (step: DemoStep): DemoStepContent =>
  demoSteps.find((item) => item.id === step) ?? demoSteps[0]!

export const stepIndex = (step: DemoStep): number => demoSteps.findIndex((item) => item.id === step)
