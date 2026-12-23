import type { DualGameResultReason, DualWinner } from '@/domain/dualGame'
import type { DualGameEvent, DualGameEventType } from '@/domain/dualEvents'
import type {
  DualSheriffElectedReason,
  DualSheriffLostReason,
  DualSheriffOutcome,
} from '@/domain/dualSheriffElection'
import { outcomeOfVote } from '@/domain/dualSheriffElection'
import type { DualVoteCount, DualVoteRecord, DualVoteTotal } from '@/domain/dualVoting'
import { sheriffVoteWeight } from '@/domain/dualVoting'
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
  'wolf-targeted': { title: '狼人行动', message: '{actors}选择击杀{target}{pierced}。' },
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
    message: '{night}{effect}命中{targets}：{status}；死因：{causes}。',
  },
  'victory-candidate': { title: '候选胜负', message: '检测到{winner}候选胜利：{reason}' },
  'victory-decision': { title: '胜负判断', message: '上帝选择{decision}：{reason}' },
  'settlement-closed': {
    title: '结算窗口关闭',
    message: '{phase}结算窗口关闭；死亡身份：{identities}。',
  },
  'sheriff-candidates-recorded': { title: '警长竞选上警', message: '上警：{identities}。' },
  'sheriff-candidates-withdrawn': { title: '警长竞选退水', message: '{identities}退水。' },
  'sheriff-vote-recorded': {
    title: '警长投票',
    message: '{stage}：{totals}弃票：{abstained}。{announcement}。',
  },
  'sheriff-decided': { title: '警长竞选结果', message: '{result}。' },
  'sheriff-transferred': { title: '警徽处置', message: '{source}将警徽{decision}{target}。' },
  'death-shot-decided': {
    title: '死亡开枪',
    message: '{actor}选择{decision}{target}。',
  },
  'dawn-announced': { title: '天亮公布', message: '{night}死亡身份：{identities}{lastWords}。' },
  'day-vote-recorded': {
    title: '放逐投票',
    message: '{stage}：{totals}弃票：{abstained}。{announcement}。',
  },
  'exile-targeted': { title: '放逐目标', message: '{target}以 {votes} 票成为放逐目标。' },
  'exile-tied': { title: '放逐平票', message: '第{attempt}次投票由{targets}平票；{decision}。' },
  'sequence-prince-decided': {
    title: '定序王子',
    message: '{actors}对原投票结果（{target}）选择{decision}。',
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
  'self-exploded': {
    title: '狼人自爆',
    message: '{actor}在{during}自爆，立即入夜；{hint}。',
  },
  'silence-carried-over': {
    title: '禁言顺延',
    message: '竞选因自爆中断，{seats}号的禁言顺延到第{round}天。',
  },
  'old-rogue-postponed': {
    title: '老流氓死亡顺延',
    message: '当天发言被自爆打断，{actor}（{cause}）顺延到第{round}天发言后死亡。',
  },
  'old-rogue-delayed': {
    title: '老流氓延迟死亡',
    message: '{actor}因{cause}进入延迟状态，将在第{round}天发言后死亡。',
  },
  'game-completed': { title: '上帝结束游戏', message: '{winner}：{reason}' },
  'mock-completed': { title: 'Mock 结束', message: '主持人手动结束 Mock；当前尚未确认自动胜利。' },
  'admin-identity-updated': {
    title: 'Super Admin 修正',
    message: '{identity}由{previous}改为{card}，状态为{status}{deathSkill}。',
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
  'wolf-targeted': { title: 'Wolf action', message: '{actors} chose to attack {target}{pierced}.' },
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
    message: '{night}{effect} hit {targets}: {status}; causes: {causes}.',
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
  'sheriff-candidates-recorded': {
    title: 'Sheriff candidates',
    message: 'Running for sheriff: {identities}.',
  },
  'sheriff-candidates-withdrawn': {
    title: 'Sheriff withdrawal',
    message: '{identities} withdrew from the sheriff election.',
  },
  'sheriff-vote-recorded': {
    title: 'Sheriff vote',
    message: '{stage}: {totals}Abstained: {abstained}. {announcement}.',
  },
  'sheriff-decided': { title: 'Sheriff election result', message: '{result}.' },
  'sheriff-transferred': { title: 'Badge disposition', message: '{source} {decision}{target}.' },
  'death-shot-decided': {
    title: 'Death shot',
    message: '{actor} chose to {decision}{target}.',
  },
  'dawn-announced': {
    title: 'Dawn',
    message: 'Identities that died {night}: {identities}{lastWords}.',
  },
  'day-vote-recorded': {
    title: 'Exile vote',
    message: '{stage}: {totals}Abstained: {abstained}. {announcement}.',
  },
  'exile-targeted': {
    title: 'Exile target',
    message: '{target} is up for exile with {votes} votes.',
  },
  'exile-tied': {
    title: 'Exile tie',
    message: 'Vote {attempt} tied between {targets}; {decision}.',
  },
  'sequence-prince-decided': {
    title: 'Sequence Prince',
    message: '{actors} chose to {decision} for the original result ({target}).',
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
  'self-exploded': {
    title: 'Self-explosion',
    message: '{actor} self-exploded during {during} and night fell at once; {hint}.',
  },
  'silence-carried-over': {
    title: 'Silence carried over',
    message:
      'A self-explosion interrupted the election, so the silence on seats {seats} moves to day {round}.',
  },
  'old-rogue-postponed': {
    title: 'Old Rogue death postponed',
    message:
      'A self-explosion cut the speeches short; {actor} ({cause}) now dies after speeches on day {round}.',
  },
  'old-rogue-delayed': {
    title: 'Old Rogue delayed death',
    message: '{actor} was delayed by {cause} and will die after speeches on day {round}.',
  },
  'game-completed': { title: 'Moderator ended the game', message: '{winner}: {reason}' },
  'mock-completed': {
    title: 'Mock complete',
    message: 'The moderator ended the mock before an automatic victory was confirmed.',
  },
  'admin-identity-updated': {
    title: 'Super Admin update',
    message: '{identity} changed from {previous} to {card}; status: {status}{deathSkill}.',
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
      dawnOrderRuleTitle: '天亮时先结算开枪还是爆炸？',
      dawnOrderRuleDescription: '昨夜死亡的猎人、狼王要开枪，同一早上炸弹也要引爆时，按这个顺序处理',
      dawnOrderShotFirst: '先开枪',
      dawnOrderBombFirst: '先爆炸',
      bombSkillRuleRequired: '请选择炸弹炸死的牌是否埋没死后技能',
      bombSkillRuleTitle: '炸弹人炸死的牌，是否埋没死后技能？',
      bombSkillRuleDescription: '埋没后，猎人、狼王不能开枪，狼美人也不会带走被魅惑的玩家',
      bombSkillSuppress: '埋没',
      bombSkillKeep: '保留',
      sheriffRulesName: '警长竞选',
      sheriffRulesDescription: '竞选、全部上警，以及竞选中自爆后的处理',
      sheriffElectionRuleTitle: '本局是否有警长竞选？',
      sheriffElectionRuleDescription: '首夜行动收齐后先竞选警长，再结算并公布夜间死亡',
      sheriffElectionOn: '有',
      sheriffElectionOff: '没有',
      sheriffAllRunRuleTitle: '全部上警时，是否保留竞选发言？',
      sheriffAllRunRuleDescription:
        '2–7 号全部上警时没有人能投票，本局没有警长；保留则先依次发言，再宣布结果',
      sheriffAllRunSpeeches: '保留发言',
      sheriffAllRunSkip: '直接宣布',
      laterPoisonRuleTitle: '枪牌首夜被刀、第二夜又中毒，能否开枪？',
      laterPoisonRuleDescription:
        '竞选中有人自爆，首夜推迟结算时才会出现；同一夜又刀又毒始终不能开枪',
      laterPoisonShotForbidden: '不能',
      laterPoisonShotAllowed: '可以',
      silenceCarryRuleTitle: '第一天因竞选中自爆结束，首夜的禁言是否顺延？',
      silenceCarryRuleDescription:
        '顺延则第二天与次夜被禁言的玩家一起生效；白天发言开始后才自爆的，不顺延',
      silenceCarryOn: '顺延',
      silenceCarryOff: '不顺延',
      charmRepeatRuleTitle: '狼美人能否连续两夜魅惑同一玩家？',
      charmRepeatRuleDescription: '隔一夜或中间空魅一次后，总是可以再选；只在本局有狼美人时生效',
      charmRepeatAllowed: '可以',
      charmRepeatForbidden: '不能',
      charmShotRuleTitle: '被狼美人带走的猎人、狼王能否开枪？',
      charmShotRuleDescription: '同时中毒的始终不能开枪；只在本局有狼美人时生效',
      charmShotAllowed: '可以',
      charmShotForbidden: '不能',
      endGameTitle: '结束本局',
      endGameRuling: '系统裁定',
      endGameHint: '选择获胜方后立即结束；点错可按“上一步”撤回。',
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
      dawnOrderRuleTitle: 'At dawn, settle shots or the bomb first?',
      dawnOrderRuleDescription:
        'Applies when a card that died at night may shoot on the same morning the bomb goes off',
      dawnOrderShotFirst: 'Shots first',
      dawnOrderBombFirst: 'Bomb first',
      bombSkillRuleRequired: 'Choose whether bomb deaths suppress death skills',
      bombSkillRuleTitle: 'Do bomb deaths suppress death skills?',
      bombSkillRuleDescription:
        'When suppressed, Hunter and Wolf King cannot shoot and Wolf Beauty takes nobody with her',
      bombSkillSuppress: 'Suppress',
      bombSkillKeep: 'Keep',
      sheriffRulesName: 'Sheriff election',
      sheriffRulesDescription:
        'The election, what happens when everyone runs, and after a self-explosion',
      sheriffElectionRuleTitle: 'Is there a sheriff election?',
      sheriffElectionRuleDescription:
        'Held after the first night’s actions, before its deaths are settled and announced',
      sheriffElectionOn: 'Yes',
      sheriffElectionOff: 'No',
      sheriffAllRunRuleTitle: 'Keep the speeches when everyone runs?',
      sheriffAllRunRuleDescription:
        'When seats 2–7 all run nobody can vote, so there is no sheriff. Speeches can still be held first',
      sheriffAllRunSpeeches: 'Keep speeches',
      sheriffAllRunSkip: 'Announce at once',
      laterPoisonRuleTitle: 'Attacked one night and poisoned the next: may a gun card shoot?',
      laterPoisonRuleDescription:
        'Only matters when a self-explosion during the election delayed the first night’s settlement. Attacked and poisoned on the same night, it never shoots',
      laterPoisonShotForbidden: 'No',
      laterPoisonShotAllowed: 'Yes',
      silenceCarryRuleTitle: 'Does the first night’s silence carry over after an election explosion?',
      silenceCarryRuleDescription:
        'If so, it applies on day 2 together with the next night’s silence. An explosion after the day’s speeches have started never carries it over',
      silenceCarryOn: 'Carry over',
      silenceCarryOff: 'Drop it',
      charmRepeatRuleTitle: 'May Wolf Beauty charm the same player two nights in a row?',
      charmRepeatRuleDescription:
        'After a night on someone else or on nobody, the player can always be chosen again. Only matters with Wolf Beauty in play',
      charmRepeatAllowed: 'Yes',
      charmRepeatForbidden: 'No',
      charmShotRuleTitle: 'May a hunter or wolf king who dies through the charm shoot?',
      charmShotRuleDescription:
        'A card that was also poisoned never shoots. Only matters with Wolf Beauty in play',
      charmShotAllowed: 'Yes',
      charmShotForbidden: 'No',
      endGameTitle: 'End the game',
      endGameRuling: 'System ruling',
      endGameHint: 'Choosing a winner ends the game at once. Use Back to undo a mistake.',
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

export const renderWinner = (winner: DualWinner, locale: SupportedLocale): string =>
  ({
    good: locale === 'zh-CN' ? '好人胜利' : 'Good wins',
    wolf: locale === 'zh-CN' ? '狼人胜利' : 'Wolves win',
    'third-party': locale === 'zh-CN' ? '第三方胜利' : 'Third party wins',
    draw: locale === 'zh-CN' ? '本局平局' : 'Draw',
  })[winner]

export const renderNightName = (night: number, locale: SupportedLocale): string =>
  locale === 'zh-CN' ? (night === 1 ? '首夜' : `第 ${night} 夜`) : `night ${night}`

/** Who voted for one target, for example 「2号、3号（警长 1.5 票）、乌鸦 +1 票」. */
export const renderVoteVoters = (total: DualVoteTotal, locale: SupportedLocale): string => {
  const zh = locale === 'zh-CN'
  const voters = total.voterSeats.map((seat) => {
    const label = zh ? `${seat}号` : `seat ${seat}`
    if (seat !== total.sheriffVoterSeat) return label
    return zh ? `${label}（警长 ${sheriffVoteWeight} 票）` : `${label} (sheriff, ${sheriffVoteWeight})`
  })
  const crow = total.crowBonus
    ? [zh ? `乌鸦 +${total.crowBonus} 票` : `crow +${total.crowBonus}`]
    : []
  return [...voters, ...crow].join(zh ? '、' : ', ')
}

/** The line the moderator reads out after a vote. */
export const renderVoteAnnouncement = (record: DualVoteRecord, locale: SupportedLocale): string => {
  const zh = locale === 'zh-CN'
  const votes = record.totals[0]?.votes ?? 0
  if (record.outcome === 'no-votes') return zh ? '无人得票，无人出局' : 'No votes; nobody is exiled'
  if (record.outcome === 'exile') {
    return zh
      ? `${record.leadingSeats[0]} 号 ${votes} 票出局`
      : `Seat ${record.leadingSeats[0]} is out with ${votes} votes`
  }
  const seats = record.leadingSeats
    .map((seat) => (zh ? `${seat} 号` : `seat ${seat}`))
    .join(zh ? '、' : ', ')
  if (record.stage === 'pk') {
    return zh
      ? `${seats}各 ${votes} 票，再次平票，无人出局`
      : `Tied again at ${votes} votes: ${seats}; nobody is exiled`
  }
  return zh
    ? `${seats}各 ${votes} 票平票，进入 PK`
    : `Tied at ${votes} votes: ${seats}; tie-break vote next`
}

/** Why the election ended the way it did. `candidate` names the winner, if there is one. */
const renderSheriffReason = (
  reason: DualSheriffElectedReason | DualSheriffLostReason,
  candidate: string,
  locale: SupportedLocale,
): string => {
  const zh = locale === 'zh-CN'
  switch (reason) {
    case 'most-votes':
      return zh ? `${candidate}得票最多，当选警长` : `${candidate} has the most votes and is sheriff`
    case 'unopposed':
      return zh
        ? `只有${candidate}竞选，自动当选警长`
        : `Only ${candidate} is running and becomes sheriff`
    case 'nobody-ran':
      return zh ? '没有人竞选，本局没有警长' : 'Nobody is running; there is no sheriff'
    case 'nobody-can-vote':
      return zh
        ? '所有人都上警，没有人能投票，本局没有警长'
        : 'Everyone ran, so nobody can vote; there is no sheriff'
    case 'no-voters-left':
      return zh
        ? '没有人能投票，本局没有警长'
        : 'Nobody is left who can vote; there is no sheriff'
    case 'all-abstained':
      return zh ? '全员弃票，本局没有警长' : 'Everyone abstained; there is no sheriff'
    case 'tied-again':
      return zh
        ? '再次平票，警徽流失，本局没有警长'
        : 'Tied again; the badge is lost and there is no sheriff'
    case 'badge-swallowed':
      return zh
        ? '竞选中两名狼人先后自爆，警徽被吞，本局没有警长'
        : 'Two wolves self-exploded during the election; the badge is destroyed and there is no sheriff'
  }
}

/** The line the moderator reads out when a round of the sheriff election ends. */
export const renderSheriffAnnouncement = (
  outcome: DualSheriffOutcome,
  count: DualVoteCount | null,
  locale: SupportedLocale,
): string => {
  const zh = locale === 'zh-CN'
  const votes = count?.totals[0]?.votes ?? 0
  const leaders = (count?.leadingSeats ?? [])
    .map((seat) => (zh ? `${seat} 号` : `seat ${seat}`))
    .join(zh ? '、' : ', ')
  if (outcome.decision === 'pk') {
    return zh
      ? `${leaders}各 ${votes} 票平票，进入 PK`
      : `Tied at ${votes} votes: ${leaders}; tie-break vote next`
  }
  if (outcome.reason === 'most-votes') {
    return zh
      ? `${leaders} ${votes} 票，当选警长`
      : `Elected sheriff with ${votes} votes: ${leaders}`
  }
  if (outcome.reason === 'tied-again') {
    return zh
      ? `${leaders}各 ${votes} 票，再次平票，警徽流失，本局没有警长`
      : `Tied again at ${votes} votes: ${leaders}; the badge is lost and there is no sheriff`
  }
  const candidate =
    outcome.decision === 'elected' ? (zh ? ` ${outcome.seat} 号` : `seat ${outcome.seat}`) : ''
  return renderSheriffReason(outcome.reason, candidate, locale)
}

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
    'self-explode': locale === 'zh-CN' ? '自爆' : 'self-explosion',
  }
  switch (reason.code) {
    case 'manual-mock-complete':
      return locale === 'zh-CN' ? '主持人手动结束 Mock。' : 'The moderator ended the mock.'
    case 'moderator-decision':
      return locale === 'zh-CN'
        ? '由上帝直接判定本局结果。'
        : 'The moderator decided the outcome.'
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
  const nightName = (night: number) => renderNightName(night, locale)
  const voteCountParams = (count: DualVoteCount) => ({
    stage:
      count.stage === 'pk' ? local('PK 重投', 'Tie-break vote') : local('第一次投票', 'First vote'),
    totals: count.totals
      .map((total) =>
        local(
          `${identity(total.targetIdentityId)} ${total.votes} 票（${renderVoteVoters(total, locale)}）；`,
          `${identity(total.targetIdentityId)} ${total.votes} (${renderVoteVoters(total, locale)}); `,
        ),
      )
      .join(''),
    abstained: seatList(count.abstainedSeats),
  })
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
        pierced: event.payload.piercedIdentityId
          ? `${local('，并刀穿', ' and pierced through to ')}${identity(event.payload.piercedIdentityId)}`
          : '',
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
          self: local('魅惑自己，不带走任何人', 'charmed herself, nobody follows'),
          suppressed: local('死于炸弹，技能已埋没', 'suppressed by the bomb'),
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
        night: event.payload.night
          ? local(`${nightName(event.payload.night)}的`, `[${nightName(event.payload.night)}] `)
          : '',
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
          {
            prevented: '已阻止',
            'pending-death': '进入待死亡',
            'additional-cause': '追加死因',
            'dying-earlier': '这张牌已按更早的一夜死亡',
            'no-effect': '这张牌此前已经死亡，落空',
          }[event.payload.status],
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
        decision: local('继续结算', 'continue settlement'),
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
    case 'sheriff-candidates-recorded':
    case 'sheriff-candidates-withdrawn':
      return { identities: identities(event.payload.identityIds) }
    case 'sheriff-vote-recorded':
      return {
        ...voteCountParams(event.payload),
        announcement: renderSheriffAnnouncement(
          outcomeOfVote(event.payload),
          event.payload,
          locale,
        ),
      }
    case 'sheriff-decided': {
      const { reason, targetIdentityId } = event.payload
      const winner = targetIdentityId ? identity(targetIdentityId) : ''
      if (reason) return { result: renderSheriffReason(reason, winner, locale) }
      return {
        result: winner
          ? local(`${winner}当选警长`, `${winner} is sheriff`)
          : local('警徽流失，本局没有警长', 'The badge is lost; there is no sheriff'),
      }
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
    case 'dawn-announced': {
      const { deadIdentityIds, night, lastWords } = event.payload
      return {
        identities: identities(deadIdentityIds),
        night: night ? local(nightName(night), `on ${nightName(night)}`) : local('本夜', 'tonight'),
        lastWords:
          night && deadIdentityIds.length
            ? lastWords
              ? local('（有遗言）', ' (with last words)')
              : local('（没有遗言）', ' (no last words)')
            : '',
      }
    }
    case 'day-vote-recorded':
      return {
        ...voteCountParams(event.payload),
        announcement: renderVoteAnnouncement(event.payload, locale),
      }
    case 'exile-targeted':
      return {
        target: identity(event.payload.targetIdentityId),
        votes: event.payload.votes,
      }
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
        target: event.payload.originalTargetIdentityIds.length
          ? identities(event.payload.originalTargetIdentityIds)
          : local('无人得票', 'no votes'),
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
    case 'self-exploded':
      return {
        actor: identity(event.payload.actorIdentityId),
        during:
          event.payload.during === 'sheriff-election'
            ? local('警长竞选发言时', 'the sheriff election speeches')
            : local('白天发言时', 'the day speeches'),
        hint:
          event.payload.knifeHintSeat === null
            ? local('没有指刀', 'no target was suggested to the wolves')
            : local(
                `指刀 ${event.payload.knifeHintSeat} 号`,
                `seat ${event.payload.knifeHintSeat} was suggested to the wolves`,
              ),
      }
    case 'silence-carried-over':
      return { seats: seatList(event.payload.seats), round: event.payload.appliesOnRound }
    case 'old-rogue-postponed':
    case 'old-rogue-delayed':
      return {
        actor: identity(event.payload.actorIdentityId),
        cause: event.payload.cause === 'poison' ? local('中毒', 'poison') : local('负伤', 'shot'),
        round: event.payload.diesAfterSpeechOnRound,
      }
    case 'game-completed':
      return {
        winner: renderWinner(event.payload.winner, locale),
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
        deathSkill:
          event.payload.deathSkillAllowed === null
            ? ''
            : event.payload.deathSkillAllowed
              ? local('，允许发动死后技能', '; death skill allowed')
              : local('，不允许发动死后技能', '; death skill not allowed'),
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
