# 新 Codex Chat 开发交接 Prompt

> 将本文件全文作为新 Codex chat 的首条消息发送。新会话应直接在当前仓库继续工作，不要从零重新规划。

---

你正在继续开发本地仓库：

`/Users/raeliu/gitProj/wwolf-timesaver`

这是一个 Vue 3 + TypeScript + Vite + Pinia + Vitest 的单设备狼人杀上帝助手。当前重点是“双身份玩法”的第一套固定 7 人、13 张身份牌板子。

## 本次工作目标

继续实现正式双身份规则。不要只做现状报告或重新写一份泛泛的开发计划；先检查当前代码与未提交改动，然后完成一个可测试、可回归的纵向切片。

下一项最高优先级任务是：

**先规范卡牌 Schema、对局配置、结构化事件和中英文内容边界，然后实现结算窗口内核。**

这一步必须保持为小型基础重构：领域状态中不再新增中文展示字符串，卡牌描述与规则执行分离，历史事件可以在切换语言后重新渲染。完成后继续消除当前 `damageSeat()` 立即杀死上牌、立即启用下牌的错误行为，为完整夜序、开枪链、魅惑、炸弹和候选胜负判断建立底座。

## 开始前必须做的检查

1. 运行 `git status --short` 和 `git diff --check`。
2. 完整阅读 `docs/dual-identity-requirements-template.md`。这是当前游戏规则的最高优先级本地依据。
3. 阅读这些实现文件：
   - `src/domain/dualGame.ts`
   - `src/domain/dualCards.ts`
   - `src/domain/dualBoardPresets.ts`
   - `src/domain/dualNightOrder.ts`
   - `src/domain/dualDeathSkills.ts`
   - `src/stores/dualGame.ts`
   - `src/views/DualGameView.vue`
   - `src/views/DualSetupView.vue`
4. 阅读现有双身份测试：
   - `src/test/dual-game-flow.spec.ts`
   - `src/test/dual-card-model.spec.ts`
   - `src/test/dual-death-skills.spec.ts`
   - `src/test/dual-first-board.spec.ts`
5. 检查是否存在 `AGENTS.md`；如果存在，按其作用域执行。

当前工作树有未提交修改和未跟踪文件，这些都是正在进行的用户工作。不得 reset、checkout、覆盖或删除它们；只做与当前任务有关的增量修改。

`README.md` 与 `docs/development-plan.md` 部分内容仍描述旧的单身份或早期 Mock 范围，已经落后。发生冲突时，以最新需求文档、当前领域模型和本 Prompt 中列出的已确认规则为准。

## 当前实现状态

已经完成：

- 双身份页面、配置、圆桌、首夜按角色登记、旧版夜间流程、放逐、撤销和复盘 Mock。
- 身份实例 key 使用 `seat:slot`，例如 `2:upper`、`2:lower`、`1:god`。
- 上帝固定为 1 号，仅持一张身份牌，可以死亡，也参与清狼胜利判断。
- 角色卡数据已经迁移到 `src/domain/dualCards.ts`。
- 第一套固定 13 张牌已经建模于 `src/domain/dualBoardPresets.ts`。
- 已确认的 14 段夜序已经建模于 `src/domain/dualNightOrder.ts`。
- 枪械死亡技能资格、允许放弃开枪、合法目标过滤已经建模于 `src/domain/dualDeathSkills.ts`。
- 当前基线为 8 个测试文件、41 项测试通过；lint、typecheck、build 通过。

仍未完成：

- `firstDualBoardPreset` 尚未接入配置页和正式主持流程。
- `firstDualBoardNightOrder` 尚未驱动 Pinia 状态机；当前 `DualGameStep`、`nextNightStep()` 和页面 switch 仍是旧的硬编码顺序。
- `dualRoleOrder` 和 `dualRoleGroups` 仍只开放旧 Mock 支持的角色，这是有意的临时状态。不要在主持状态机支持新角色之前直接把全部角色开放给用户选择。
- `damageSeat()` 会立刻写入 `deadIdentityKeys`；`activeIdentity()` 因而会立刻把下牌视为生效。这违反结算窗口规则。
- 狼刀和毒药目前主要按 seat 保存，虽然事件会记录 identity key；正式效果必须锁定身份实例 ID，不能在结算过程中漂移到下牌。
- `resolveNight()` 会在狼刀或毒药后直接结束游戏，无法让上帝选择是否在候选胜负节点正式结束，也无法继续记录后续效果。
- 开枪尚未接入主持页面与死亡链。
- 禁言长老、隐狼、乌鸦、守墓人、定序王子、炸弹人、白痴、老流氓尚未形成完整可玩流程。
- 目前无后端和持久化，仍是内存状态。

## 第一套固定板子：唯一默认口径

参与者共 7 人：1 号上帝 + 2–7 号六名双牌玩家，共 13 张身份牌。

- 神职：预言家、女巫、猎人，各 1 张。
- 狼人：狼王、普通狼人、隐狼，各 1 张。
- 平民类别：禁言长老、乌鸦、守墓人、定序王子、炸弹人、白痴、老流氓，各 1 张。
- 本固定板没有普通平民、狼美人。
- 需求文档出现其她候选板子时，不得覆盖这套第一期固定牌池。

## 必须遵守的核心规则

### 身份与阵营

- 身份牌实例是最小行动、资源和结算单位，不是玩家。
- 2–7 号有上牌和下牌；上牌先启用，下牌处于 dormant。
- 上牌死亡后，下牌只能在当前结算窗口关闭时启用，不能在同一窗口中途启用。
- 一个玩家任意身份为狼牌，则该玩家整局属于狼人阵营；但行动资格只看当前生效身份。
- 上下相同角色的技能和资源互相独立。
- 金宝宝只能由两张 `civilian` 类别牌自动推导。永远只有“民 + 民”能组成金宝宝。
- 白痴若配置成神职类别，就不能组成金宝宝；第一套固定板按平民类别处理。
- 上帝只有一张身份，永远不可能是金宝宝。

### 目标锁定与结算窗口

- 行动选择目标时必须锁定当时的具体身份实例 ID，而不是只保存玩家 seat。
- 同一窗口后续效果不得因为上牌较早被标记死亡而自动改打下牌。
- 同一身份在一个窗口中可被多个效果命中，但只发生一次生命周期死亡转换。
- 每个行动、资源消耗和死亡原因都要分别保留在复盘中。
- 例如狼刀和毒药同时命中 A 上牌：A 上牌只死一次，毒药仍消耗，两个操作都记录；A 下牌不承受第二次伤害。
- 炸弹人一次炸多人属于同一“同时死亡组”。放逐、开枪、魅惑连带属于依次结算。
- 白天窗口在放逐、遗言、警徽移交及其死亡链全部完成后关闭；之后才启用下牌。
- 骑士决斗成功并立刻入夜是明确例外：进入黑夜的瞬间就是白天窗口边界。
- 狼人自爆进入黑夜时，下牌在进入黑夜的边界启用。

### 胜负

- 系统检测到胜负条件时只产生“候选胜负/决胜点”，不得擅自终止剩余效果。
- 页面应向上帝提供【判断游戏结束】入口。
- 上帝立即结束时，后续尚未执行的效果不结算、不写入复盘。
- 上帝不结束时，流程继续，后续行动、资源和结果照常记录。
- 胜负优先按死亡顺序；死亡顺序无法区分时按行动顺序；两者都无法区分的同一同时死亡组才是平局。
- 复盘应标注按规则本应形成的决胜点。

### 枪械死亡技能

- 必须用一次死亡的完整原因集合判断，不能只取一个“最终死因”。
- 猎人和狼王被狼刀、放逐或枪击带走时可以开枪。
- 只要完整原因集合包含毒药，就不能开枪。
- 被狼美人魅惑连带死亡的猎人、狼王能否开枪由开局配置决定，默认不能。
- 狼王被骑士决斗处死时不能开枪。
- 被炸弹人带死能否开枪由本局 config 决定；默认值尚未确认，不得擅自选择。
- Super Admin 强制死亡时必须逐次询问是否允许死亡技能，不能复用炸弹 config。
- 白狼王只能通过自爆开枪；猎人和狼王不存在自爆开枪。
- 取得开枪资格后可以放弃开枪。
- 合法枪击目标是场上所有 lifecycle 为 `active` 的身份实例；不按阵营过滤。
- dormant、pending-death、dead 和完全出局玩家均不能成为枪击目标。
- 放弃和实际开枪都应写入复盘。

### 已确认的普通目标规则

- 狼刀不限制自刀或刀队友；只能命中目标当前生效身份，不能绕过上牌直接刀下牌。
- 有有效狼人时允许主动空刀，并记录具体行动狼身份主动空刀。
- 没有有效狼人时仍展示完全相同的狼人主持词，不做自动朗读；使用空刀并记录“场上无狼导致空刀”。
- 预言家可查自己、可空验，不可查完全出局玩家。
- 女巫是否可同夜双药由 config 决定，默认不可以；可毒自己，不可毒完全出局玩家。
- 完全出局玩家通常不可成为任何目标，只有复活或明确的特殊规则例外。
- 隐狼在自己的狼人环节认识当前狼队，不需要上帝告知此前刀人或死亡历史。

## 已确认的夜间顺序

正式顺序来自 `firstDualBoardNightOrder`：

1. 禁言长老
2. 狼队（不含隐狼；狼王登记/举手）
3. 隐狼行动
4. 女巫
5. 猎人状态
6. 狼王状态
7. 乌鸦
8. 守墓人
9. 定序王子（仅首夜登记）
10. 炸弹人（仅首夜登记）
11. 白痴（仅首夜登记）
12. 老流氓（仅首夜登记）
13. 隐狼学习（只有精确身份信息规则生效时出现）
14. 预言家
15. 统一结算

从第二夜开始，主持词只说“某角色请睁眼”，不再暴露上牌/下牌。

角色死亡后原则上仍展示相同主持词，避免泄露身份是否已经出局。若上帝尝试替实际已死亡角色录入动作，系统应显示清晰确认提示与原因，而不是静默执行或自动跳过。

## 本轮第一优先：卡牌 Schema、配置、事件和 i18n 基座

以下示例表达目标边界，可以结合现有命名渐进迁移，不要求为了匹配示例而一次性移动所有文件。

### 推荐目录边界

```text
src/
  domain/
    cards/
      types.ts
      catalog.ts
    abilities/
      types.ts
      registry.ts
    rulesets/
      dualFirst13.ts
    events/
      types.ts
      renderContext.ts
    settlement/
  i18n/
    types.ts
    index.ts
    locales/
      zh-CN/
        cards.ts
        prompts.ts
        events.ts
        ui.ts
      en/
        cards.ts
        prompts.ts
        events.ts
        ui.ts
  presentation/
    cardArtwork.ts
```

当前项目文件较少，可以先保留 `dualCards.ts` 等平铺文件，但代码职责必须按上述边界分离。不要在同一轮同时进行大规模文件搬迁和规则重写。

### 卡牌 ID、定义和实例

稳定 ID 使用英文机器标识，不随显示语言改变：

```ts
export const dualCardIds = [
  'villager',
  'wolf',
  'wolf_beauty',
  'wolf_king',
  'hidden_wolf',
  'seer',
  'witch',
  'hunter',
  'elder',
  'crow',
  'gravedigger',
  'sequence_prince',
  'bomb',
  'idiot',
  'old_rogue',
] as const

export type DualCardId = (typeof dualCardIds)[number]
export type CampId = 'good' | 'wolf'
export type CardCategory = 'civilian' | 'divine' | 'wolf'
export type CardLifecycle = 'dormant' | 'active' | 'pending-death' | 'dead'
export type AbilityId =
  'wolf-team-action' | 'death-shot' | 'seer-inspection' | 'witch-potions' | 'elder-silence'
```

卡牌定义只保存稳定规则数据，不保存中文名称、描述或主持词：

```ts
export interface CardResourceSpec {
  id: 'antidote' | 'poison' | 'shot'
  initial: number
}

export interface DualCardDefinition {
  id: DualCardId
  camp: CampId
  defaultCategory: CardCategory
  allowedCategories?: readonly CardCategory[]
  abilityIds: readonly AbilityId[]
  resourceSpecs: readonly CardResourceSpec[]
  tags: readonly string[]
}

export const hunterCard = {
  id: 'hunter',
  camp: 'good',
  defaultCategory: 'divine',
  abilityIds: ['death-shot'],
  resourceSpecs: [{ id: 'shot', initial: 1 }],
  tags: ['status-check-at-night'],
} satisfies DualCardDefinition
```

实际发出的卡牌是独立实例。资源和 lifecycle 属于实例，不属于玩家：

```ts
export type CardStatus =
  | { type: 'hidden-wolf-learned-role'; learnedRoleId: DualCardId }
  | { type: 'silenced'; untilRound: number }

export interface DualCardInstance {
  id: string
  definitionId: DualCardId
  seat: number
  slot: 'god' | 'upper' | 'lower'
  lifecycle: CardLifecycle
  resources: Partial<Record<CardResourceSpec['id'], number>>
  statuses: CardStatus[]
}
```

不要用隐狼学习结果覆盖 `definitionId` 或实际技能身份。隐狼仍是隐狼；学习结果属于 status 或独立 inspection override。若以后有真正复制技能的卡，再增加明确的 `abilityProfileId`，不要与“查验显示身份”共用一个含糊的 `effectiveRoleId`。

### 卡牌行为与夜序

卡牌定义通过 `abilityIds` 引用行为注册表，不能把函数塞进需要序列化的卡牌数据：

```ts
export interface AbilityDefinition {
  id: AbilityId
  trigger: 'night-action' | 'death' | 'passive'
  targetPolicyId: string | null
  resolverId: string
}

export const abilityRegistry = {
  'death-shot': {
    id: 'death-shot',
    trigger: 'death',
    targetPolicyId: 'all-active-identities',
    resolverId: 'resolve-death-shot',
  },
  // 其她能力渐进补齐。
} satisfies Partial<Record<AbilityId, AbilityDefinition>>
```

夜序属于 ruleset，不属于单张卡，因为狼王和隐狼可以出现在多个步骤：

```ts
export interface NightStepDefinition {
  id: string
  order: number
  actorCardIds: readonly DualCardId[]
  kind: 'target' | 'wolf-team' | 'resource-action' | 'status-check' | 'registration'
  firstNightOnly?: boolean
  conditionId?: string
  preservePromptWhenInactive: boolean
}

export const wolfKingStatusStep: NightStepDefinition = {
  id: 'wolf-king-status',
  order: 6,
  actorCardIds: ['wolf_king'],
  kind: 'status-check',
  preservePromptWhenInactive: true,
}
```

### 固定规则、本局配置、运行状态和派生状态

不要创建可从任意模块修改的全局变量。影响对局的数据分为：

- 固定规则：身份实例是结算单位、毒药禁枪、窗口边界等，不提供开关。
- 本局配置：地方玩法开关，开局确认后冻结并写入快照。
- 运行状态：轮次、卡牌实例、资源、效果队列、事件。
- 派生状态：生效身份、金宝宝、合法目标、候选胜负，只通过纯函数或 getter 计算。

配置草稿可以包含未回答项；确认后的配置不能包含 `null`：

```ts
export interface MatchVariantDraft {
  wolfPiercing: boolean
  seerResultMode: 'camp' | 'role'
  witchCanUseBothPotions: boolean
  witchFirstNightSelfSave: boolean
  witchLaterSelfSave: boolean
  bombDeathAllowsShot: boolean | null
}

export interface ConfirmedMatchVariants extends Omit<MatchVariantDraft, 'bombDeathAllowsShot'> {
  bombDeathAllowsShot: boolean
}

export interface MatchConfig {
  schemaVersion: number
  rulesetId: 'dual-first-13'
  boardPresetId: 'first-fixed-13' | null
  cardCounts: Record<DualCardId, number>
  variants: ConfirmedMatchVariants
}

export const confirmVariants = (draft: MatchVariantDraft): ConfirmedMatchVariants => {
  if (draft.bombDeathAllowsShot === null) {
    throw new Error('开始牌局前必须选择炸弹死亡是否允许继续开枪')
  }
  return { ...draft, bombDeathAllowsShot: draft.bombDeathAllowsShot }
}
```

不要擅自替用户选择炸弹开枪默认值。配置页可以要求选择，也可以暂时阻止固定板正式开局。

### 结构化事件

当前 `DualGameEvent.label/detail` 保存中文，会导致切换英文后历史复盘无法重绘。新增事件应保存类型和参数，不保存最终展示句子：

```ts
interface BaseGameEvent {
  id: string
  round: number
  phase: 'setup' | 'night' | 'day' | 'result' | 'admin'
  createdOrder: number
}

export type DualGameEvent =
  | (BaseGameEvent & {
      type: 'wolf-targeted'
      actorIdentityIds: string[]
      targetIdentityId: string
    })
  | (BaseGameEvent & {
      type: 'poison-used'
      actorIdentityId: string
      targetIdentityId: string
      resourceId: 'poison'
    })
  | (BaseGameEvent & {
      type: 'shot-skipped'
      actorIdentityId: string
    })
  | (BaseGameEvent & {
      type: 'identity-death-pending'
      identityId: string
      causes: readonly DualDeathCause[]
      settlementGroupId: string
    })
  | (BaseGameEvent & {
      type: 'victory-candidate'
      winner: CampId | 'draw'
      decidingEventId: string
    })
```

迁移期间可增加独立 renderer 兼容现有页面，但领域事件本身不要继续添加中文：

```ts
export interface EventRenderContext {
  identityLabel(identityId: string): string
  cardName(cardId: DualCardId): string
  formatList(items: string[]): string
  translate(key: string, params?: Record<string, unknown>): string
}

export const renderGameEvent = (event: DualGameEvent, context: EventRenderContext): string => {
  switch (event.type) {
    case 'wolf-targeted':
      return context.translate('events.wolf-targeted', {
        actors: context.formatList(event.actorIdentityIds.map(context.identityLabel)),
        target: context.identityLabel(event.targetIdentityId),
      })
    case 'shot-skipped':
      return context.translate('events.shot-skipped', {
        actor: context.identityLabel(event.actorIdentityId),
      })
    default:
      return context.translate(`events.${event.type}`)
  }
}
```

不要长期保留 `default` 吞掉新增事件；正式实现应使用 `assertNever()` 确保事件联合类型完整渲染。

### 中英文内容

领域代码不依赖 Vue 或 i18n 库。为中英文定义同一个资源结构，以便编译期发现缺失卡牌：

```ts
export interface CardLocaleEntry {
  name: string
  shortLabel: string
  summary: string
  rulesText: string
}

export interface LocaleMessages {
  cards: Record<DualCardId, CardLocaleEntry>
  prompts: Record<string, { title: string; instruction: string }>
  events: Record<DualGameEvent['type'], string>
  ui: Record<string, string>
}
```

中文资源示例：

```ts
export const hunterZhCN = {
  name: '猎人',
  shortLabel: '猎',
  summary: '符合条件地死亡时可以选择开枪。',
  rulesText: '系统根据这张猎人身份的完整死亡原因集合判断开枪资格；取得资格后仍可放弃。',
} satisfies CardLocaleEntry

export const zhCNEventMessages = {
  'wolf-targeted': '{actors}选择击杀{target}。',
  'poison-used': '{actor}对{target}使用了毒药。',
  'shot-skipped': '{actor}放弃开枪。',
  'identity-death-pending': '{identity}进入待结算死亡状态。',
  'victory-candidate': '系统检测到{winner}候选胜利。',
} satisfies LocaleMessages['events']

export const hunterStatusZhCN = {
  title: '猎人请睁眼',
  instruction: '请确认猎人当前的开枪状态。',
} satisfies LocaleMessages['prompts'][string]

// 完整文件中再组装；zhCNCards 必须覆盖全部 DualCardId。
export const zhCNMessages: LocaleMessages = {
  cards: zhCNCards,
  prompts: {
    'hunter-status': hunterStatusZhCN,
  },
  events: zhCNEventMessages,
  ui: {
    continue: '继续',
  },
}
```

英文资源示例：

```ts
export const hunterEn = {
  name: 'Hunter',
  shortLabel: 'H',
  summary: 'May choose to shoot after an eligible death.',
  rulesText:
    'Eligibility uses the full set of death causes for this Hunter identity. An eligible Hunter may still decline to shoot.',
} satisfies CardLocaleEntry

export const enEventMessages = {
  'wolf-targeted': '{actors} chose to attack {target}.',
  'poison-used': '{actor} used poison on {target}.',
  'shot-skipped': '{actor} chose not to shoot.',
  'identity-death-pending': '{identity} is pending death settlement.',
  'victory-candidate': 'The system detected a candidate victory for {winner}.',
} satisfies LocaleMessages['events']

export const hunterStatusEn = {
  title: 'Hunter, wake up',
  instruction: "Confirm whether the Hunter's shot is currently available.",
} satisfies LocaleMessages['prompts'][string]

// enCards must expose exactly the same complete DualCardId set as zhCNCards.
export const enMessages: LocaleMessages = {
  cards: enCards,
  prompts: {
    'hunter-status': hunterStatusEn,
  },
  events: enEventMessages,
  ui: {
    continue: 'Continue',
  },
}
```

上述片段只展示单张卡；实际提交必须提供完整、类型检查通过的资源，不能用类型断言掩盖缺失字段。可以先建立框架并把现有双身份页面文案逐步迁移，默认语言为 `zh-CN`。

如果引入 `vue-i18n`，只允许在 app/presentation 层使用。状态快照、卡牌定义、效果和事件不得保存已经翻译的文本。建议分别预留：

- `uiLocale`：按钮、配置页等应用界面语言。
- `gameLocale`：主持词与复盘语言。

第一版可以让两者同步切换，但数据模型不要强制绑定。

语言偏好属于应用设置，不属于对局规则；切换语言不能创建游戏事件或撤销点：

```ts
export type SupportedLocale = 'zh-CN' | 'en'

export interface LocalePreferences {
  uiLocale: SupportedLocale
  gameLocale: SupportedLocale
}

export const defaultLocalePreferences: LocalePreferences = {
  uiLocale: 'zh-CN',
  gameLocale: 'zh-CN',
}
```

接入 `vue-i18n` 时可使用类似入口；具体导入路径按最终 locale 文件调整：

```ts
import { createI18n } from 'vue-i18n'

const messages = {
  'zh-CN': zhCNMessages,
  en: enMessages,
} satisfies Record<SupportedLocale, LocaleMessages>

export const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages,
})

export const setUiLocale = (locale: SupportedLocale) => {
  i18n.global.locale.value = locale
  document.documentElement.lang = locale
}
```

若本轮不安装 `vue-i18n`，也应先完成类型安全的 locale resources 和 renderer 边界；不要在领域层临时实现另一套翻译机制。

### 第一优先切片的验收要求

至少增加测试证明：

1. 每个 `DualCardId` 在中英文中都有名称、摘要和规则说明。
2. 卡牌领域定义中没有用于展示的中文名称、描述或主持词。
3. 同一个结构化事件可渲染成中文和英文，切换语言不改变事件数据。
4. 存档/快照使用卡牌 ID、事件 type 和 payload，不依赖本地化字符串。
5. 配置草稿未选择炸弹死亡开枪规则时不能转成已确认配置。
6. 隐狼学习状态不会改变隐狼自己的卡牌定义或技能身份。

完成这一切片后，再实施下面的结算窗口。不要为了追求一次完成而同时迁移全部页面。

## 本轮第二优先：结算窗口内核

优先建立纯 TypeScript 领域模型，再接入 Pinia；领域层不要依赖 Vue、Pinia、Router 或 DOM。

建议至少包含这些概念，名称可按现有代码风格调整：

- `SettlementWindow`：窗口 ID、阶段、状态、效果队列、死亡组、候选胜负、是否关闭。
- `EffectIntent` 或等价结构：动作顺序、来源身份、锁定目标身份、效果类型、资源消耗记录。
- `PendingIdentityDeath`：身份 key、完整原因集合、首次死亡顺序、是否属于同时死亡组。
- 明确的 lifecycle：`active -> pending-death -> dead`；窗口关闭后才允许 `dormant -> active`。
- 可区分“检测到候选胜负”和“正式结束游戏”的结构。

首个纵向切片至少应覆盖：

1. 狼刀选择时锁定目标身份 key。
2. 女巫得知被刀玩家，但解药与毒药最终作用于锁定身份实例。
3. 狼刀和毒药可同时命中同一身份；只死一次、两个原因和资源操作都保留。
4. 狼刀效果顺序早于女巫毒药，但在夜间统一结算。
5. 身份进入 pending-death 后，下牌仍不生效。
6. 窗口关闭时将死亡身份转成 dead，并统一启用符合条件的下牌。
7. 每个可能改变胜负的有序节点都能产生候选胜负，但不会自动调用现有 `completeGame()`。
8. 原有撤销快照应包含新增的窗口和队列状态。
9. 事件复盘保留动作、目标身份、资源消耗、所有死亡原因和决胜点信息。

不要为了兼容旧测试而保留错误语义。应更新测试断言，使它们验证新规则，例如旧测试中“`resolveNight()` 后立刻看到下牌 active”的断言需要改成验证窗口关闭边界。测试必须同时证明目标没有漂移到下牌。

完成结算窗口切片后，如果仍有充足时间，再开始用 `firstDualBoardNightOrder` 替换硬编码的 `nextNightStep()`；不要反过来先大改所有页面。

## 明确不要做的事情

- 不要发明尚未确认的角色技能细节或 config 默认值。
- 不要给主持词增加朗读、TTS 或“自动播报”功能。
- 不要把玩家当成资源或死亡状态的最小单位。
- 不要让 dormant 下牌参与技能、成为普通目标或与狼队互认。
- 不要在结算窗口中途自动启用下牌。
- 不要把多个死亡原因压缩成单一字符串后丢失结构。
- 不要让胜负检测直接截断尚未结算的效果。
- 不要把卡牌名称、描述、主持词或事件成句文本继续写入领域状态。
- 不要翻译稳定 ID，也不要让英文切换修改任何对局状态。
- 不要把隐狼学习/伪装与真正的技能复制混为一个 `effectiveRoleId`。
- 不要把新固定牌池直接暴露到配置页，除非相应角色登记和夜序已经可以完成整局。
- 不要顺手重写单身份模式或删除旧兼容路由。
- 不要使用 destructive git 命令，不要覆盖无关的未提交改动。

## 尚未确认、需要保留扩展点的问题

这些问题不应阻塞基础模型或结算窗口内核，但不要替用户决定：

- 炸弹死亡允许猎人/狼王开枪的 config 默认值。
- 第一版究竟哪些外围功能属于不可缺少的范围（`SCOPE-001`）。
- 白天遗言、警徽移交与多种死亡技能交错时的完整主持顺序。
- 隐狼“带刀状态”的获得、失去和移交条件。
- 定序王子、炸弹人、白痴、老流氓的全部技能细节与边界。
- 禁言长老、乌鸦等角色是否允许空选、自选及其她重复目标限制；已明确禁言长老不能连续两夜禁言同一玩家。

遇到这些未确认项时，先实现可配置或可扩展的数据结构；只有当本次改动必须依赖唯一答案时，才向用户提出一个具体问题。

## 工程约束

- 搜索优先使用 `rg` / `rg --files`。
- 文件修改使用 `apply_patch`，不要用 shell 重写整文件。
- 保持领域逻辑为纯函数并为边界规则补充 Vitest。
- 保留现有用户改动，避免格式化整个仓库。
- 当前页面默认语言为中文；新增用户可见文案通过 locale 资源提供，不在领域代码中硬编码。
- 代码标识符与注释延续项目现有风格。
- 对外说明中区分“已经接入 UI”和“仅完成领域建模”，不要过度宣称完成度。

## 验收命令

完成修改后至少运行：

```bash
npm run lint
npm run typecheck
npm test
npm run build
git diff --check
```

当前基线预期是 41 项测试通过；新增规则后测试数应增加。若旧测试因正确语义改变而更新，要在交付说明中指出具体变化。

## 交付要求

本轮结束时请用中文简洁说明：

1. 实际完成了哪些规则能力。
2. 哪些文件是核心改动。
3. 新增了哪些关键回归场景。
4. 五项验收命令是否全部通过。
5. 下一步最自然的开发切片是什么。
6. 仍需要用户回答的唯一或最少问题；没有阻塞问题就明确说可以继续开发。

现在开始检查仓库，先实施卡牌 Schema、结构化事件和 i18n 基座切片；通过验收后继续结算窗口内核。
