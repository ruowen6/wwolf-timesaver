import type { DualGameResultReason } from '@/domain/dualGame'
import type { DualGameEvent, DualGameEventType } from '@/domain/dualEvents'
import { enCards } from '@/i18n/locales/en/cards'
import { zhCNCards } from '@/i18n/locales/zh-CN/cards'
import type { EventLocaleEntry, LocaleMessages, SupportedLocale } from '@/i18n/types'

const zhCNEvents = {
  'identities-registered': { title: '身份同步', message: '登记{identities}为{card}。' },
  'identity-registration-completed': {
    title: '身份登记完成',
    message: '已登记{identityCount}张身份牌；金宝宝为{goldBabySeats}。',
  },
  'gold-babies-confirmed': { title: '金宝宝确认', message: '首夜确认{seats}号为金宝宝。' },
  'wolf-targeted': { title: '狼人行动', message: '{actors}选择击杀{target}。' },
  'wolf-passed': { title: '狼人空刀', message: '{actors}本夜空刀（{reason}）。' },
  'seer-inspected': { title: '预言家查验', message: '{actors}查验了{target}，结果为{camp}。' },
  'elder-targeted': {
    title: '禁言长老',
    message: '{actors}选择{target}在第{round}天被禁言。',
  },
  'hidden-wolf-targeted': { title: '隐狼带刀', message: '{actors}选择击杀{target}。' },
  'hidden-wolf-passed': { title: '隐狼带刀', message: '{actors}本夜空刀（{reason}）。' },
  'hidden-wolf-learned': {
    title: '隐狼学习',
    message: '{actors}选择学习{target}；系统记录为{card}。',
  },
  'wolf-beauty-charmed': {
    title: '狼美人魅惑',
    message: '{actors}选择魅惑{target}。',
  },
  'wolf-beauty-linked': {
    title: '狼美人殉情',
    message: '{actor}死亡后对{target}的连带结果：{status}。',
  },
  'crow-targeted': {
    title: '乌鸦诅咒',
    message: '{actors}诅咒{target}，第{round}天放逐时额外+{votes}票。',
  },
  'gravedigger-inspected': {
    title: '守墓人信息',
    message: '{actors}查看上一个放逐身份{target}，阵营为{camp}。',
  },
  'antidote-used': { title: '女巫解药', message: '{actors}对{target}使用了解药。' },
  'antidote-skipped': { title: '女巫解药', message: '{actors}没有使用解药。' },
  'poison-used': { title: '女巫毒药', message: '{actors}对{target}使用了毒药。' },
  'poison-skipped': { title: '女巫毒药', message: '{actors}没有使用毒药。' },
  'role-status-confirmed': {
    title: '身份状态',
    message: '{card}身份已完成当前状态确认：{actors}。',
  },
  'inactive-role-skipped': { title: '身份跳过', message: '当前没有生效的{card}身份，本夜不行动。' },
  'night-step-confirmed': { title: '夜间步骤', message: '{step}已确认；行动身份：{actors}。' },
  'settlement-effect-resolved': {
    title: '效果结算',
    message: '{effect}命中{targets}：{status}；死因：{causes}。',
  },
  'victory-candidate': { title: '候选胜负', message: '检测到{winner}候选胜利：{reason}' },
  'victory-decision': { title: '胜负判断', message: '上帝选择{decision}：{reason}' },
  'settlement-closed': {
    title: '结算窗口关闭',
    message: '{phase}结算窗口关闭；死亡身份：{identities}。',
  },
  'sheriff-decided': { title: '警长竞选', message: '警徽结果：{target}。' },
  'sheriff-transferred': { title: '警徽处置', message: '{source}将警徽{decision}{target}。' },
  'death-shot-decided': {
    title: '死亡开枪',
    message: '{actor}选择{decision}{target}。',
  },
  'dawn-announced': { title: '天亮公布', message: '本夜死亡身份：{identities}。' },
  'exile-targeted': { title: '放逐投票', message: '{target}被锁定为放逐身份。' },
  'exile-tied': { title: '放逐平票', message: '第{attempt}次投票由{targets}平票；{decision}。' },
  'sequence-prince-decided': {
    title: '定序王子',
    message: '{actors}对原放逐目标{target}选择{decision}。',
  },
  'idiot-reveal-decided': {
    title: '白痴翻牌',
    message: '{actor}选择{decision}。',
  },
  'bomb-scheduled': {
    title: '炸弹已待命',
    message: '{actor}将在第{round}天引爆，原投票座位：{seats}。',
  },
  'bomb-detonated': {
    title: '炸弹引爆',
    message: '{actor}的炸弹命中{targets}。',
  },
  'old-rogue-delayed': {
    title: '老流氓延迟死亡',
    message: '{actor}因{cause}进入延迟状态，将在第{round}天发言后死亡。',
  },
  'game-completed': { title: '游戏结束', message: '{winner}：{reason}' },
  'mock-completed': { title: 'Mock 结束', message: '主持人手动结束 Mock；当前尚未确认自动胜利。' },
  'admin-identity-updated': {
    title: 'Super Admin 修正',
    message: '{identity}由{previous}改为{card}，状态为{status}。',
  },
} satisfies Record<DualGameEventType, EventLocaleEntry>

const enEvents = {
  'identities-registered': {
    title: 'Identity sync',
    message: 'Registered {identities} as {card}.',
  },
  'identity-registration-completed': {
    title: 'Identity registration complete',
    message: 'Registered {identityCount} identities. Gold Babies: {goldBabySeats}.',
  },
  'gold-babies-confirmed': {
    title: 'Gold Babies confirmed',
    message: 'Seats {seats} were confirmed as Gold Babies.',
  },
  'wolf-targeted': { title: 'Wolf action', message: '{actors} chose to attack {target}.' },
  'wolf-passed': { title: 'Wolf pass', message: '{actors} did not attack ({reason}).' },
  'seer-inspected': {
    title: 'Seer inspection',
    message: '{actors} inspected {target}; result: {camp}.',
  },
  'elder-targeted': {
    title: 'Elder silence',
    message: '{actors} silenced {target} for day {round}.',
  },
  'hidden-wolf-targeted': {
    title: 'Hidden Wolf attack',
    message: '{actors} chose to attack {target}.',
  },
  'hidden-wolf-passed': {
    title: 'Hidden Wolf pass',
    message: '{actors} did not attack ({reason}).',
  },
  'hidden-wolf-learned': {
    title: 'Hidden Wolf learning',
    message: '{actors} chose {target}; the system recorded {card}.',
  },
  'wolf-beauty-charmed': {
    title: 'Wolf Beauty charm',
    message: '{actors} charmed {target}.',
  },
  'wolf-beauty-linked': {
    title: 'Wolf Beauty linked death',
    message: "After {actor}'s death, the link to {target} was {status}.",
  },
  'crow-targeted': {
    title: 'Crow curse',
    message: '{actors} cursed {target} with +{votes} exile vote on day {round}.',
  },
  'gravedigger-inspected': {
    title: 'Gravedigger information',
    message: '{actors} inspected the last exiled identity {target}; camp: {camp}.',
  },
  'antidote-used': { title: 'Witch antidote', message: '{actors} used the antidote on {target}.' },
  'antidote-skipped': { title: 'Witch antidote', message: '{actors} did not use the antidote.' },
  'poison-used': { title: 'Witch poison', message: '{actors} used poison on {target}.' },
  'poison-skipped': { title: 'Witch poison', message: '{actors} did not use poison.' },
  'role-status-confirmed': {
    title: 'Identity status',
    message: '{card} status was confirmed for {actors}.',
  },
  'inactive-role-skipped': {
    title: 'Identity skipped',
    message: 'No active {card} identity; no action this night.',
  },
  'night-step-confirmed': {
    title: 'Night step',
    message: '{step} was confirmed; acting identities: {actors}.',
  },
  'settlement-effect-resolved': {
    title: 'Effect settlement',
    message: '{effect} hit {targets}: {status}; causes: {causes}.',
  },
  'victory-candidate': {
    title: 'Candidate victory',
    message: 'Candidate victory for {winner}: {reason}',
  },
  'victory-decision': {
    title: 'Victory decision',
    message: 'The moderator chose to {decision}: {reason}',
  },
  'settlement-closed': {
    title: 'Settlement closed',
    message: 'The {phase} window closed; dead identities: {identities}.',
  },
  'sheriff-decided': { title: 'Sheriff election', message: 'Sheriff result: {target}.' },
  'sheriff-transferred': { title: 'Badge disposition', message: '{source} {decision}{target}.' },
  'death-shot-decided': {
    title: 'Death shot',
    message: '{actor} chose to {decision}{target}.',
  },
  'dawn-announced': { title: 'Dawn', message: 'Identities that died tonight: {identities}.' },
  'exile-targeted': { title: 'Exile vote', message: '{target} was locked as the exiled identity.' },
  'exile-tied': {
    title: 'Exile tie',
    message: 'Vote {attempt} tied between {targets}; {decision}.',
  },
  'sequence-prince-decided': {
    title: 'Sequence Prince',
    message: '{actors} chose to {decision} for the original target {target}.',
  },
  'idiot-reveal-decided': {
    title: 'Idiot reveal',
    message: '{actor} chose to {decision}.',
  },
  'bomb-scheduled': {
    title: 'Bomb scheduled',
    message: "{actor}'s bomb will detonate on day {round}; voter seats: {seats}.",
  },
  'bomb-detonated': {
    title: 'Bomb detonated',
    message: "{actor}'s bomb hit {targets}.",
  },
  'old-rogue-delayed': {
    title: 'Old Rogue delayed death',
    message: '{actor} was delayed by {cause} and will die after speeches on day {round}.',
  },
  'game-completed': { title: 'Game complete', message: '{winner}: {reason}' },
  'mock-completed': {
    title: 'Mock complete',
    message: 'The moderator ended the mock before an automatic victory was confirmed.',
  },
  'admin-identity-updated': {
    title: 'Super Admin update',
    message: '{identity} changed from {previous} to {card}; status: {status}.',
  },
} satisfies Record<DualGameEventType, EventLocaleEntry>

export const localeMessages = {
  'zh-CN': {
    cards: zhCNCards,
    prompts: {
      'hunter-status': { title: '猎人请睁眼', instruction: '请确认猎人当前的开枪状态。' },
    },
    events: zhCNEvents,
    ui: {
      groupWolfName: '狼人阵营',
      groupWolfDescription: '首次共同睁眼时逐类登记，再选择狼刀目标',
      groupGodName: '神职阵营',
      groupGodDescription: '登记后原地继续查验、用药或确认技能',
      groupCivilianName: '平民阵营',
      groupCivilianDescription: '两个平民类别身份组成金宝宝',
      boardPresetFirst13Name: '第一套固定 13 张牌',
      bombShotRuleRequired: '请选择炸弹死亡是否允许枪牌开枪',
      bombShotRuleTitle: '炸弹死亡后的开枪',
      bombShotRuleDescription: '炸弹造成的死亡是否允许猎人、狼王继续发动开枪技能',
      bombShotRuleAria: '炸弹死亡是否允许开枪',
      allow: '允许',
      forbid: '禁止',
    },
  },
  en: {
    cards: enCards,
    prompts: {
      'hunter-status': {
        title: 'Hunter, wake up',
        instruction: "Confirm whether the Hunter's shot is currently available.",
      },
    },
    events: enEvents,
    ui: {
      groupWolfName: 'Wolf team',
      groupWolfDescription:
        'Register wolf identities during their first shared wake-up, then choose a target',
      groupGodName: 'Divine roles',
      groupGodDescription:
        'Register, then inspect, use resources, or confirm status in the same step',
      groupCivilianName: 'Civilian roles',
      groupCivilianDescription: 'Two civilian-category identities form a Gold Baby',
      boardPresetFirst13Name: 'First fixed 13-card board',
      bombShotRuleRequired: 'Choose whether a bomb death allows gun roles to shoot',
      bombShotRuleTitle: 'Shots after a bomb death',
      bombShotRuleDescription:
        'Choose whether Hunter and Wolf King may shoot after dying to a bomb',
      bombShotRuleAria: 'Whether a bomb death allows shots',
      allow: 'Allow',
      forbid: 'Forbid',
    },
  },
} satisfies Record<SupportedLocale, LocaleMessages>

export interface DualEventRenderContext {
  identityLabel(identityId: string): string
  formatList(items: string[]): string
}

const fillTemplate = (template: string, params: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(params[key] ?? `{${key}}`))

const list = (items: string[], locale: SupportedLocale, context: DualEventRenderContext) =>
  items.length ? context.formatList(items) : locale === 'zh-CN' ? '无' : 'none'

const cardName = (cardId: keyof typeof zhCNCards, locale: SupportedLocale) =>
  localeMessages[locale].cards[cardId].name

export const renderGameResultReason = (
  reason: DualGameResultReason,
  locale: SupportedLocale,
): string => {
  const effect = {
    'wolf-attack': locale === 'zh-CN' ? '狼刀' : 'wolf attack',
    poison: locale === 'zh-CN' ? '毒药' : 'poison',
    exile: locale === 'zh-CN' ? '放逐' : 'exile',
    shot: locale === 'zh-CN' ? '枪击' : 'shot',
    bomb: locale === 'zh-CN' ? '炸弹' : 'bomb',
    charm: locale === 'zh-CN' ? '魅惑连带' : 'charm link',
  }
  switch (reason.code) {
    case 'manual-mock-complete':
      return locale === 'zh-CN' ? '主持人手动结束 Mock。' : 'The moderator ended the mock.'
    case 'all-wolves-dead':
      return locale === 'zh-CN'
        ? `${effect[reason.effectType]}结算后，所有狼人身份均已死亡。`
        : `After ${effect[reason.effectType]} settlement, all wolf identities are dead.`
    case 'all-gold-babies-dead':
      return locale === 'zh-CN'
        ? `${effect[reason.effectType]}结算后，所有金宝宝的两张身份均已死亡。`
        : `After ${effect[reason.effectType]} settlement, both identities of every Gold Baby are dead.`
    case 'simultaneous-victory':
      return locale === 'zh-CN'
        ? `${effect[reason.effectType]}的同一同时死亡组同时满足双方胜利条件。`
        : `The same ${effect[reason.effectType]} death group satisfied both victory conditions.`
    case 'admin-all-wolves-dead':
      return locale === 'zh-CN'
        ? '管理员修正后，所有狼人身份均已死亡。'
        : 'After the admin update, all wolf identities are dead.'
    case 'admin-no-gold-baby-alive':
      return locale === 'zh-CN'
        ? '管理员修正后，场上已没有存活金宝宝。'
        : 'After the admin update, no Gold Baby remains alive.'
  }
}

const eventParams = (
  event: DualGameEvent,
  locale: SupportedLocale,
  context: DualEventRenderContext,
): Record<string, string | number> => {
  const identity = (id: string) => context.identityLabel(id)
  const identities = (ids: string[]) => list(ids.map(identity), locale, context)
  const seatList = (seats: number[]) => list(seats.map(String), locale, context)
  const local = (zh: string, en: string) => (locale === 'zh-CN' ? zh : en)
  switch (event.type) {
    case 'identities-registered':
      return {
        identities: identities(event.payload.identityIds),
        card: cardName(event.payload.cardId, locale),
      }
    case 'identity-registration-completed':
      return {
        identityCount: event.payload.identityCount,
        goldBabySeats: seatList(event.payload.goldBabySeats),
      }
    case 'gold-babies-confirmed':
      return { seats: seatList(event.payload.seats) }
    case 'wolf-targeted':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: identity(event.payload.targetIdentityId),
      }
    case 'wolf-passed':
      return {
        actors: identities(event.payload.actorIdentityIds),
        reason:
          event.payload.reason === 'chosen'
            ? local('主动选择', 'chosen')
            : local('没有生效狼人', 'no active wolf'),
      }
    case 'seer-inspected':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: identity(event.payload.targetIdentityId),
        camp: event.payload.resultCamp === 'wolf' ? local('狼人', 'wolf') : local('好人', 'good'),
      }
    case 'elder-targeted':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: identity(event.payload.targetIdentityId),
        round: event.payload.appliesOnRound,
      }
    case 'hidden-wolf-targeted':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: identity(event.payload.targetIdentityId),
      }
    case 'hidden-wolf-passed':
      return {
        actors: identities(event.payload.actorIdentityIds),
        reason:
          event.payload.reason === 'chosen'
            ? local('主动选择', 'chosen')
            : local('尚未带刀', 'not carrying'),
      }
    case 'hidden-wolf-learned':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: event.payload.targetIdentityId
          ? identity(event.payload.targetIdentityId)
          : local('未选择目标', 'no target'),
        card: event.payload.learnedCardId
          ? cardName(event.payload.learnedCardId, locale)
          : local('未知', 'unknown'),
      }
    case 'wolf-beauty-charmed':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: event.payload.targetIdentityId
          ? identity(event.payload.targetIdentityId)
          : local('无人', 'nobody'),
      }
    case 'wolf-beauty-linked':
      return {
        actor: identity(event.payload.actorIdentityId),
        target: event.payload.targetIdentityId
          ? identity(event.payload.targetIdentityId)
          : local('无目标', 'no target'),
        status: {
          queued: local('已进入死亡结算', 'queued for death'),
          immune: local('老流氓免疫', 'immune'),
          unavailable: local('目标已失效', 'target unavailable'),
          'no-target': local('未选择魅惑目标', 'no charm target'),
        }[event.payload.status],
      }
    case 'crow-targeted':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: identity(event.payload.targetIdentityId),
        round: event.payload.appliesOnRound,
        votes: event.payload.bonusVotes,
      }
    case 'gravedigger-inspected':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: event.payload.targetIdentityId
          ? identity(event.payload.targetIdentityId)
          : local('无放逐目标', 'no exiled identity'),
        camp:
          event.payload.resultCamp === 'wolf'
            ? local('狼人', 'wolf')
            : event.payload.resultCamp === 'good'
              ? local('好人', 'good')
              : local('无', 'none'),
      }
    case 'antidote-used':
    case 'poison-used':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: identity(event.payload.targetIdentityId),
      }
    case 'antidote-skipped':
    case 'poison-skipped':
      return { actors: identities(event.payload.actorIdentityIds) }
    case 'role-status-confirmed':
      return {
        card: cardName(event.payload.cardId, locale),
        actors: identities(event.payload.actorIdentityIds),
      }
    case 'inactive-role-skipped':
      return { card: cardName(event.payload.cardId, locale) }
    case 'night-step-confirmed':
      return { step: event.payload.stepId, actors: identities(event.payload.actorIdentityIds) }
    case 'settlement-effect-resolved':
      return {
        effect: local(
          {
            'wolf-attack': '狼刀',
            poison: '毒药',
            exile: '放逐',
            shot: '枪击',
            bomb: '炸弹',
            charm: '魅惑连带',
          }[event.payload.effectType],
          event.payload.effectType,
        ),
        targets: identities(event.payload.targetIdentityIds),
        status: local(
          { prevented: '已阻止', 'pending-death': '进入待死亡', 'additional-cause': '追加死因' }[
            event.payload.status
          ],
          event.payload.status,
        ),
        causes: list([...event.payload.deathCauses], locale, context),
      }
    case 'victory-candidate':
      return {
        winner:
          event.payload.winner === 'draw'
            ? local('平局', 'draw')
            : event.payload.winner === 'good'
              ? local('好人', 'good')
              : local('狼人', 'wolf'),
        reason: renderGameResultReason(event.payload.reason, locale),
      }
    case 'victory-decision':
      return {
        decision:
          event.payload.decision === 'accept'
            ? local('结束游戏', 'end the game')
            : local('继续结算', 'continue settlement'),
        reason: renderGameResultReason(event.payload.reason, locale),
      }
    case 'settlement-closed':
      return {
        phase:
          event.payload.phase === 'night'
            ? local('夜间', 'night')
            : event.payload.phase === 'day'
              ? local('白天', 'day')
              : local('管理', 'admin'),
        identities: identities(event.payload.deadIdentityIds),
      }
    case 'sheriff-decided':
      return {
        target: event.payload.targetIdentityId
          ? identity(event.payload.targetIdentityId)
          : local('警徽流失', 'badge lost'),
      }
    case 'sheriff-transferred':
      return {
        source: identity(event.payload.sourceIdentityId),
        decision:
          event.payload.decision === 'destroyed'
            ? local('撕毁，未移交给任何人', 'destroyed the badge; no transfer to ')
            : local('移交给', 'transferred the badge to '),
        target: event.payload.targetIdentityId ? identity(event.payload.targetIdentityId) : '',
      }
    case 'death-shot-decided':
      return {
        actor: identity(event.payload.actorIdentityId),
        decision: event.payload.targetIdentityId
          ? local('开枪带走', 'shoot ')
          : local('放弃开枪', 'skip the shot'),
        target: event.payload.targetIdentityId ? identity(event.payload.targetIdentityId) : '',
      }
    case 'dawn-announced':
      return { identities: identities(event.payload.deadIdentityIds) }
    case 'exile-targeted':
      return { target: identity(event.payload.targetIdentityId) }
    case 'exile-tied':
      return {
        attempt: event.payload.attempt,
        targets: identities(event.payload.tiedIdentityIds),
        decision:
          event.payload.decision === 'revote'
            ? local('进入平票重投', 'proceed to a tie-break vote')
            : local('本轮无人被放逐', 'no one is exiled'),
      }
    case 'sequence-prince-decided':
      return {
        actors: identities(event.payload.actorIdentityIds),
        target: identity(event.payload.originalTargetIdentityId),
        decision:
          event.payload.decision === 'revote'
            ? local('发动技能并重新投票', 'rewind and revote')
            : local('保留结果', 'keep the result'),
      }
    case 'idiot-reveal-decided':
      return {
        actor: identity(event.payload.actorIdentityId),
        decision:
          event.payload.decision === 'reveal'
            ? local('翻牌免疫放逐', 'reveal and prevent exile')
            : local('不翻牌，接受放逐', 'accept exile'),
      }
    case 'bomb-scheduled':
      return {
        actor: identity(event.payload.actorIdentityId),
        round: event.payload.detonatesOnRound,
        seats: seatList(event.payload.voterSeats),
      }
    case 'bomb-detonated':
      return {
        actor: identity(event.payload.actorIdentityId),
        targets: identities(event.payload.targetIdentityIds),
      }
    case 'old-rogue-delayed':
      return {
        actor: identity(event.payload.actorIdentityId),
        cause: event.payload.cause === 'poison' ? local('中毒', 'poison') : local('负伤', 'shot'),
        round: event.payload.diesAfterSpeechOnRound,
      }
    case 'game-completed':
      return {
        winner:
          event.payload.winner === 'draw'
            ? local('本局平局', 'Draw')
            : event.payload.winner === 'good'
              ? local('好人胜利', 'Good wins')
              : local('狼人胜利', 'Wolves win'),
        reason: renderGameResultReason(event.payload.reason, locale),
      }
    case 'mock-completed':
      return {}
    case 'admin-identity-updated':
      return {
        identity: identity(event.payload.identityId),
        previous: event.payload.previousCardId
          ? cardName(event.payload.previousCardId, locale)
          : local('空', 'empty'),
        card: cardName(event.payload.cardId, locale),
        status: event.payload.alive ? local('存活', 'alive') : local('死亡', 'dead'),
      }
    default:
      return assertNever(event)
  }
}

const assertNever = (value: never): never => {
  throw new Error(`Unhandled dual event: ${JSON.stringify(value)}`)
}

export const renderGameEvent = (
  event: DualGameEvent,
  locale: SupportedLocale,
  context: DualEventRenderContext,
) => {
  const entry = localeMessages[locale].events[event.type]
  return {
    title: entry.title,
    detail: fillTemplate(entry.message, eventParams(event, locale, context)),
  }
}
