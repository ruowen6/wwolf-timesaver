<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import AppProgress from '@/components/common/AppProgress.vue'
import SaveStatus from '@/components/common/SaveStatus.vue'
import EndGamePanel from '@/components/dual/EndGamePanel.vue'
import DualBallotBoard from '@/components/dual/DualBallotBoard.vue'
import DualRoundTable from '@/components/dual/DualRoundTable.vue'
import DualSelfExplode from '@/components/dual/DualSelfExplode.vue'
import DualSheriffElection from '@/components/dual/DualSheriffElection.vue'
import DualVoteTally from '@/components/dual/DualVoteTally.vue'
import GodToolbox from '@/components/dual/GodToolbox.vue'
import IdentityReveal from '@/components/game/IdentityReveal.vue'
import PromptPanel from '@/components/game/PromptPanel.vue'
import SeatGrid from '@/components/game/SeatGrid.vue'
import { dualRoleOrder, dualWolfRoleIds } from '@/domain/dualCards'
import type { DualGameStep, DualIdentityDeath, DualRoleId } from '@/domain/dualGame'
import { dualIdentityKey } from '@/domain/dualGame'
import type { DualGameEvent } from '@/domain/dualEvents'
import type { DualBallot } from '@/domain/dualVoting'
import type { SeatView } from '@/domain/game'
import { renderGameResultReason, renderNightName, renderVoteAnnouncement } from '@/i18n'
import { dualRoleById } from '@/presentation/dualCards'
import { useDualGameStore } from '@/stores/dualGame'
import { useDualSaveStore } from '@/stores/dualSave'

const game = useDualGameStore()
const save = useDualSaveStore()
const router = useRouter()
const selected = ref<string[]>([])
const selectedGoldBabySeats = ref<number[]>([])
const choice = ref<boolean | null>(null)
const viewedPrivateInfo = ref(false)
const error = ref('')
const notice = ref('')
const pierce = ref(false)
const withdrawingSeats = ref<number[]>([])
const saveLabel = computed(() => {
  if (save.writeStatus === 'failed') return '无法保存到本机，刷新会丢失进度'
  if (save.writeStatus === 'trimmed') return '已自动保存，较早的“上一步”未保存'
  return '已自动保存到本机'
})
const victoryCandidateReason = computed(() =>
  game.currentVictoryCandidate
    ? renderGameResultReason(game.currentVictoryCandidate.reason, 'zh-CN')
    : '',
)
const registrationRoleId = computed<DualRoleId | null>(() => {
  // After registration is complete, changed counts come from Super Admin, not a missing card.
  if (game.identityConfirmed) return null
  const roleIdsByStep: Partial<Record<DualGameStep, DualRoleId[]>> = {
    elder: ['elder'],
    wolves: dualWolfRoleIds,
    'hidden-wolf-action': ['hidden_wolf'],
    'witch-info': ['witch'],
    'hunter-check': ['hunter'],
    crow: ['crow'],
    gravedigger: ['gravedigger'],
    'sequence-prince': ['sequence_prince'],
    bomb: ['bomb'],
    idiot: ['idiot'],
    'old-rogue': ['old_rogue'],
    seer: ['seer'],
  }
  const roleIds = roleIdsByStep[game.step] ?? []
  return (
    roleIds.find((roleId) => game.identityCountByRole(roleId) !== game.config.cardCounts[roleId]) ??
    null
  )
})
const registrationRole = computed(() =>
  registrationRoleId.value ? dualRoleById[registrationRoleId.value] : null,
)
const registrationCount = computed(() =>
  registrationRoleId.value ? game.config.cardCounts[registrationRoleId.value] : 0,
)
const isRegisteringIdentity = computed(() => Boolean(registrationRoleId.value))
const registeredIdentityCount = computed(() =>
  dualRoleOrder.reduce((total, roleId) => total + game.identityCountByRole(roleId), 0),
)
const allSpecialRolesRegistered = computed(() =>
  dualRoleOrder
    .filter((roleId) => roleId !== 'villager')
    .every((roleId) => game.identityCountByRole(roleId) === game.config.cardCounts[roleId]),
)
const identityBlocked = computed(
  () => allSpecialRolesRegistered.value && !game.identityConfirmed && !registrationRoleId.value,
)
const goldBabySeatViews = computed<SeatView[]>(() => game.playerSeats.map((number) => ({ number })))
const ballots = computed<DualBallot[]>({
  get: () => game.countableDayBallots,
  set: (value) => game.setBallotDraft(value),
})
const dayVoteSeatViews = computed<SeatView[]>(() =>
  game.seats.map((number) => {
    if (!game.activeIdentityBySeat(number)) return { number, dead: true }
    if (number === 1) return { number, statusLabel: '不投票', unavailableReason: '上帝不投票' }
    return game.seatCanVote(number)
      ? { number, statusLabel: 'PK 台', unavailableReason: 'PK 台上的玩家不能投票' }
      : { number, statusLabel: '无投票权', unavailableReason: '白痴翻牌后已失去投票权' }
  }),
)
const voteAnnouncement = computed(() =>
  game.dayVoteRecord ? renderVoteAnnouncement(game.dayVoteRecord, 'zh-CN') : '',
)
const showVoteTally = computed(() =>
  ['vote-result', 'sequence-prince-decision', 'idiot-reveal', 'day-result'].includes(game.step),
)
const nobodyExiled = computed(
  () => game.step === 'day-result' && game.selections.exileTargetIdentityKey === null,
)
const isAdminFollowUp = computed(() => game.settlementWindow?.id.startsWith('settlement-admin-'))

const stepProgress: Record<DualGameStep, number> = {
  'night-intro': 1,
  'gold-babies': 2,
  wolves: 3,
  'wolf-beauty-charm': 4,
  seer: 4,
  'seer-result': 5,
  'witch-info': 6,
  'witch-save': 7,
  'witch-poison': 8,
  'hunter-check': 9,
  'wolf-king-check': 10,
  elder: 3,
  'hidden-wolf-action': 5,
  crow: 11,
  gravedigger: 12,
  'sequence-prince': 13,
  bomb: 14,
  idiot: 15,
  'old-rogue': 16,
  'hidden-wolf-learn': 17,
  'night-resolve': 19,
  'sheriff-election': 20,
  'death-shot': 21,
  'sheriff-transfer': 21,
  dawn: 22,
  'dawn-shots': 22,
  'bomb-resolve': 22,
  'day-speech': 23,
  'old-rogue-resolve': 23,
  'day-vote': 23,
  'vote-result': 24,
  'sequence-prince-decision': 24,
  'idiot-reveal': 24,
  'day-result': 24,
  'game-over': 25,
}

const nobodyCanVoteForSheriff = computed(
  () => game.sheriffElection.enrolledSeats.length > 0 && game.sheriffVoterSeats.length === 0,
)
const happenedToday = (test: (event: DualGameEvent) => boolean) =>
  game.events.some((event) => event.round === game.round && test(event))
const morningAfterElection = computed(() =>
  happenedToday((event) => event.type === 'sheriff-decided'),
)
/** The election was cut short yesterday and nothing has happened in it yet this morning. */
const electionJustResumed = computed(
  () =>
    game.sheriffElection.explodedSeats.length > 0 &&
    !happenedToday((event) => event.type.startsWith('sheriff-')),
)
const lastDayEvents = computed(() => game.events.filter((event) => event.round === game.round - 1))
const nightAfterExplosion = computed(() =>
  lastDayEvents.value.some((event) => event.type === 'self-exploded'),
)
const badgeJustSwallowed = computed(() =>
  lastDayEvents.value.some(
    (event) => event.type === 'sheriff-decided' && event.payload.reason === 'badge-swallowed',
  ),
)
const isSpeechTime = computed(
  () =>
    game.step === 'day-speech' ||
    (game.step === 'sheriff-election' && game.sheriffElection.stage === 'speeches'),
)
const silenceNotice = computed(() =>
  game.silencedSeatsForToday.length
    ? `${game.silencedSeatsForToday.join('、')} 号被禁言，只能用手势表达。`
    : '',
)
const knifeHintLine = computed(() =>
  game.knifeHintForTonight ? `自爆的狼指刀 ${game.knifeHintForTonight} 号` : '',
)
const sheriffPrompt = computed(() => {
  const { stage, pkSeats, explodedSeats, voteCount } = game.sheriffElection
  const seats = game.sheriffCandidateSeats.join('、')
  if (stage === 'signup') {
    return {
      eyebrow: '警长竞选 · 上警',
      title: '谁要竞选警长？',
      prompt: '天亮了，请睁眼。现在竞选警长，要上警的玩家请举手。',
      instruction: '先不要公布昨夜信息：夜间死亡还没有结算，将死的玩家也可以参选和当选。',
    }
  }
  if (stage === 'speeches' && pkSeats.length) {
    return {
      eyebrow: '警长竞选 · PK',
      title: electionJustResumed.value ? '继续 PK 台发言' : 'PK 台发言',
      prompt: electionJustResumed.value
        ? `天亮了，请睁眼。警长竞选继续，由 ${seats} 号接着昨天的 PK 发言，然后重新投票。`
        : `${seats} 号平票，请依次发言，然后重新投票。`,
      instruction: '再次平票则警徽流失，本局没有警长。',
    }
  }
  if (stage === 'speeches') {
    return {
      eyebrow: '警长竞选 · 发言',
      title: electionJustResumed.value ? '继续竞选发言' : '竞选发言',
      prompt: electionJustResumed.value
        ? `天亮了，请睁眼。警长竞选继续，从昨天被打断的发言接着进行，还在竞选的是 ${seats} 号。`
        : `请 ${seats} 号依次发言。要退水的玩家，请在投票前示意。`,
      instruction: `${electionJustResumed.value ? '先不要公布夜间死亡。' : ''}${
        nobodyCanVoteForSheriff.value
          ? '没有人能投票：发言结束后宣布没有警长；退水到只剩一人时自动当选。'
          : '退水后首轮不能投票，进入 PK 才恢复投票权；只剩一人时自动当选。'
      }`,
    }
  }
  if (stage === 'vote') {
    const exploded = explodedSeats.length ? `自爆的 ${explodedSeats.join('、')} 号不能投票。` : ''
    return pkSeats.length
      ? {
          eyebrow: '警长竞选 · PK 重投',
          title: '记录 PK 重投',
          prompt: `请 PK 台以外的玩家重新投票，只能投给 ${seats} 号。`,
          instruction: `退水的玩家恢复投票权，每人 1 票。${exploded}`,
        }
      : {
          eyebrow: '警长竞选 · 投票',
          title: '记录警长投票',
          prompt: `请没有上警的玩家投票，可以投给 ${seats} 号，也可以弃票。`,
          instruction: `只有一开始就没上警的玩家能投票，每人 1 票。${exploded}全员弃票则没有警长。`,
        }
  }
  return {
    eyebrow: `警长竞选 · ${voteCount ? '唱票' : '结果'}`,
    title: voteCount ? '警长投票唱票' : '宣布竞选结果',
    prompt: `${electionJustResumed.value ? '天亮了，请睁眼。警长竞选继续。' : ''}请按下方结果，向全场宣布。`,
    instruction: voteCount
      ? '记错了可以按“上一步”回去改票，已经录入的票会保留。'
      : '记错了可以按“上一步”回去修改。',
  }
})

const fixedPlaceholderStepLabels: Partial<Record<DualGameStep, string>> = {
  'wolf-king-check': '狼王',
  'sequence-prince': '定序王子',
  bomb: '炸弹人',
  idiot: '白痴',
  'old-rogue': '老流氓',
}

const prompt = computed(() => {
  if (registrationRole.value) {
    const wolfPrompt = dualWolfRoleIds.includes(registrationRole.value.id)
    return {
      eyebrow: `第 ${game.round} 夜 · 身份同步`,
      title: wolfPrompt ? '狼人请睁眼' : `${registrationRole.value.name}请睁眼`,
      prompt: `${registrationRole.value.name}上牌请睁眼，下牌请举手；上帝若持本角色，请点选1号上帝牌。`,
      instruction: `在圆桌上点选 ${registrationCount.value} 张${registrationRole.value.name}身份；1号上帝只有一张牌，确认后留在当前角色环节。`,
      tone: 'night' as const,
    }
  }
  const placeholderLabel = fixedPlaceholderStepLabels[game.step]
  if (placeholderLabel) {
    return {
      eyebrow: `第 ${game.round} 夜 · ${placeholderLabel}`,
      title: `${placeholderLabel}请睁眼`,
      prompt: `请按正式夜序完成${placeholderLabel}主持确认。`,
      instruction:
        game.round === 1
          ? '身份已经在本步骤登记；尚未确认的技能目标细节暂不自动执行。'
          : '主持词保持一致；若身份已失效，系统仍保留本步骤避免泄露信息。',
      tone: 'night' as const,
    }
  }
  const content: Partial<
    Record<
      DualGameStep,
      { eyebrow: string; title: string; prompt: string; instruction: string; tone: 'night' | 'day' }
    >
  > = {
    'night-intro': {
      eyebrow: `第 ${game.round} 夜 · 准备`,
      title: '天黑请闭眼',
      prompt: nightAfterExplosion.value
        ? `有狼人自爆${badgeJustSwallowed.value ? '，警徽被吞，本局没有警长' : ''}。现在天黑，所有玩家请闭眼。`
        : '请确认所有玩家已经闭眼。角色第一次睁眼时，我们同步登记上下身份。',
      instruction: nightAfterExplosion.value
        ? game.suspendedNights.length
          ? '先不要公布之前的夜间死亡：该死的牌还没有结算，今晚照常行动。自爆者的下牌今晚已经启用。'
          : '自爆者如果还有下牌，今晚已经启用。'
        : '无需提前登记身份；之后每次登记都紧接该角色当晚的行动。',
      tone: 'night',
    },
    'gold-babies': {
      eyebrow: '第一夜 · 金宝宝确认',
      title: '金宝宝请睁眼',
      prompt: '请金宝宝睁眼互认，上帝同步标记他们的座位。',
      instruction: `点击整张玩家号牌；1号上帝不参与，至少选择1人且最多选择 ${game.config.variants.goldBabyLimit} 人。`,
      tone: 'night',
    },
    wolves: {
      eyebrow: `第 ${game.round} 夜 · 狼人`,
      title: game.hasActiveWolfTeam ? '狼人请选择击杀目标' : '本夜没有生效普通狼队',
      prompt: knifeHintLine.value
        ? `${knifeHintLine.value}，请狼人选择今晚要刀的玩家。`
        : game.hasActiveWolfTeam
          ? '请选择今晚要击杀的玩家。'
          : '所有非隐狼狼牌均未生效或已出局，本步骤空刀。',
      instruction: game.hasActiveWolfTeam
        ? '可选择一张当前生效牌，也可不选目标主动空刀；下牌狼人尚未启用时不参与行动。'
        : '主持词保持一致；确认后记录“场上无狼导致空刀”。',
      tone: 'night',
    },
    'wolf-beauty-charm': {
      eyebrow: `第 ${game.round} 夜 · 狼美人`,
      title: game.isRoleActive('wolf_beauty') ? '选择魅惑目标' : '本夜没有生效狼美人',
      prompt: '狼美人死亡时，前一夜的魅惑目标将依次殉情死亡。',
      instruction: `可以空选，也可以选狼队友；选自己等于空魅。${game.config.variants.wolfBeautyMayRepeatCharm ? '' : '本局不能连续两夜魅惑同一玩家。'}被魅惑连带的猎人或狼王${game.config.variants.charmDeathAllowsShot ? '可以' : '不能'}开枪，老流氓免疫。`,
      tone: 'night',
    },
    seer: {
      eyebrow: `第 ${game.round} 夜 · 预言家`,
      title: game.isRoleActive('seer') ? '预言家请选择查验目标' : '本夜没有生效预言家',
      prompt: game.isRoleActive('seer')
        ? '请选择你今晚要查验的玩家。'
        : '预言家只登记在未启用的下牌，本夜不进行查验。',
      instruction: game.isRoleActive('seer')
        ? '查验目标当前生效牌，结果会先保持遮罩。'
        : '确认后跳过本角色，继续下一项夜间流程。',
      tone: 'night',
    },
    'seer-result': {
      eyebrow: `第 ${game.round} 夜 · 私密结果`,
      title: '请向预言家示意',
      prompt: '只在确认四周安全后查看查验结果。',
      instruction: '结果已按行动发生时的身份写入复盘记录。',
      tone: 'night',
    },
    'witch-info': {
      eyebrow: `第 ${game.round} 夜 · 女巫`,
      title: game.isRoleActive('witch') ? '女巫请睁眼' : '本夜没有生效女巫',
      prompt: game.isRoleActive('witch')
        ? '今晚被狼人击杀的是下方玩家。'
        : '女巫只登记在未启用的下牌，本夜不能查看狼刀或使用药剂。',
      instruction: game.isRoleActive('witch')
        ? '确认狼刀信息后，继续选择解药与毒药。'
        : '确认后跳过本角色，继续下一项夜间流程。',
      tone: 'night',
    },
    'witch-save': {
      eyebrow: `第 ${game.round} 夜 · 解药`,
      title: '是否使用解药？',
      prompt: '你有一瓶解药，要救这张当前生效牌吗？',
      instruction: game.piercedIdentityKey
        ? '本夜狼队刀穿：解药只能救一张牌，使用后上牌死亡、下牌存活。'
        : '药剂效果只作用于目标当前生效牌。',
      tone: 'night',
    },
    'witch-poison': {
      eyebrow: `第 ${game.round} 夜 · 毒药`,
      title: '是否使用毒药？',
      prompt: '你有一瓶毒药，要毒杀一张当前生效牌吗？',
      instruction: '选择使用后，在圆桌上点选目标当前生效的半张号牌。',
      tone: 'night',
    },
    'hunter-check': {
      eyebrow: `第 ${game.round} 夜 · 猎人`,
      title: game.isRoleActive('hunter') ? '确认猎人技能状态' : '本夜没有生效猎人',
      prompt: game.isRoleActive('hunter')
        ? '猎人请确认今晚的技能手势。'
        : '猎人只登记在未启用的下牌，本夜不确认技能。',
      instruction: '当前演示只同步身份和技能状态，开枪细则待规则定稿。',
      tone: 'night',
    },
    elder: {
      eyebrow: `第 ${game.round} 夜 · 禁言长老`,
      title: game.isRoleActive('elder') ? '选择次日禁言目标' : '本夜没有生效禁言长老',
      prompt: game.isRoleActive('elder')
        ? '禁言长老请选择一名玩家，该玩家今天白天只能用手势表达。'
        : '禁言长老只登记在未启用的下牌，本夜不行动。',
      instruction: '可以空选；不能连续两夜禁言同一玩家。效果跟随玩家，不因上牌当夜死亡而转移目标。',
      tone: 'night',
    },
    'hidden-wolf-action': {
      eyebrow: `第 ${game.round} 夜 · 隐狼`,
      title: game.hiddenWolfCanCarry ? '隐狼已带刀' : '隐狼尚未带刀',
      prompt: game.hiddenWolfCanCarry
        ? `${knifeHintLine.value && `${knifeHintLine.value}。`}其它狼人身份已全部出局，请选择今夜击杀目标。`
        : '请向隐狼示意当前狼队；本夜不参与普通狼刀。',
      instruction: game.hiddenWolfCanCarry ? '可选择当前生效身份，也可主动空刀。' : '确认后继续。',
      tone: 'night',
    },
    crow: {
      eyebrow: `第 ${game.round} 夜 · 乌鸦`,
      title: game.isRoleActive('crow') ? '选择诅咒目标' : '本夜没有生效乌鸦',
      prompt: '被诅咒玩家在今天放逐投票中额外获得 1 票。',
      instruction: '可以空选；不能连续两夜诅咒同一玩家。',
      tone: 'night',
    },
    gravedigger: {
      eyebrow: `第 ${game.round} 夜 · 守墓人`,
      title: '查看上一个放逐身份',
      prompt: game.round === 1 ? '首夜只登记身份，没有可查看的放逐信息。' : '请私下向守墓人示意阵营。',
      instruction: '只查看上一个实际放逐死亡的具体身份。',
      tone: 'night',
    },
    'hidden-wolf-learn': {
      eyebrow: `第 ${game.round} 夜 · 隐狼学习`,
      title: '选择要学习的玩家',
      prompt: '学习结果只供系统记录，不向隐狼公开。',
      instruction: '可以空选；若预言家后续精确查验该隐狼，显示学习到的身份，阵营仍为好人。',
      tone: 'night',
    },
    'death-shot': {
      eyebrow: `第 ${game.round} ${game.settlementWindow?.phase === 'night' ? '夜' : '天'} · 死亡技能`,
      title: `${game.currentDeathShotCardId === 'wolf_king' ? '狼王' : '猎人'}是否开枪？`,
      prompt: '可以选择一张场上当前生效的身份带走，也可放弃开枪。',
      instruction: '待结算死亡、未启用下牌和已死亡身份不能成为目标；开枪后立即逐项结算。',
      tone: game.settlementWindow?.phase === 'night' ? 'night' : 'day',
    },
    'night-resolve': {
      eyebrow: `第 ${game.round} 夜 · 统一结算`,
      title: game.currentVictoryCandidate
        ? '检测到候选胜负'
        : game.sheriffElectionPending
          ? '夜间行动已收齐'
          : morningAfterElection.value
            ? '结算昨夜效果'
            : '所有人请闭眼',
      prompt:
        victoryCandidateReason.value ||
        (game.sheriffElectionPending
          ? game.suspendedNights.length
            ? '仍不结算或公布夜间死亡，先回到警长竞选。'
            : '暂不结算或公布夜间死亡，先完成警长竞选。'
          : morningAfterElection.value
            ? '警长竞选已经结束，请稍等，马上公布昨夜信息。'
            : game.suspendedNights.length
              ? '前几夜推迟的死亡和今夜一起结算，天亮后分别公布。'
              : '现在按顺序结算夜间效果。'),
      instruction: game.currentVictoryCandidate
        ? '上帝可以现在判断游戏结束，或继续执行队列中的后续效果。'
        : game.sheriffElectionPending
          ? '狼刀与毒药目标仍是未结算的生效身份；这些玩家仍可参选并当选警长。'
          : game.settlementWindow?.status === 'awaiting-close'
            ? '效果已全部结算；若警长待死亡，先处置警徽，再关闭窗口并启用下牌。'
            : '先结算狼刀，再结算毒药；每个可能改变胜负的节点只生成候选结果。',
      tone: 'night',
    },
    'sheriff-election': { ...sheriffPrompt.value, tone: 'night' },
    'sheriff-transfer': {
      eyebrow:
        game.settlementWindow?.phase === 'night'
          ? `第 ${game.round} 夜 · 死亡警长处置警徽`
          : `第 ${game.round} 天 · 死亡警长处置警徽`,
      title: '移交或撕毁警徽',
      prompt: '警长当前的身份牌已经死亡，请先处置警徽。',
      instruction: '死亡上牌仍在处理警徽，下牌尚未启动，因此不能把警徽移交给自己的下牌。',
      tone: game.settlementWindow?.phase === 'night' ? 'night' : 'day',
    },
    dawn: {
      eyebrow: `第 ${game.round} 天 · 天亮`,
      title: morningAfterElection.value
        ? game.nightDeathReports.length > 1
          ? '逐夜公布死亡信息'
          : '公布昨夜信息'
        : '天亮了，请睁眼',
      prompt:
        game.nightDeathReports.length > 1
          ? '请按屏幕结果，向全场分别公布每一夜的信息。'
          : '请按屏幕结果，向全场公布昨夜信息。',
      instruction: `${game.nightDeathReports.length > 1 ? '逐夜分别公布；只有首夜死亡的玩家有遗言。' : ''}现场不公开死亡身份；身份信息只保留在主持和复盘界面。`,
      tone: 'day',
    },
    'dawn-shots': {
      eyebrow: `第 ${game.round} 天 · ${isAdminFollowUp.value ? 'Super Admin 修正后续' : '天亮后死亡技能'}`,
      title: game.currentVictoryCandidate
        ? '死后技能产生候选胜负'
        : isAdminFollowUp.value
          ? '处理修正引发的死后技能'
          : '处理天亮后的开枪结果',
      prompt:
        victoryCandidateReason.value ||
        (isAdminFollowUp.value
          ? '修正造成的死亡允许发动死后技能，现在依次结算。'
          : '昨夜死亡信息已经公布，现在结算可发动的猎人或狼王开枪。'),
      instruction: isAdminFollowUp.value
        ? '处理完死后技能和警徽后，会回到修正前的步骤。'
        : '枪牌选择在天亮后进行；处理完全部连锁开枪，再进入白天发言与投票。',
      tone: 'day',
    },
    'bomb-resolve': {
      eyebrow: `第 ${game.round} 天 · 炸弹引爆`,
      title: game.currentVictoryCandidate ? '炸弹产生候选胜负' : '结算炸弹波及',
      prompt: victoryCandidateReason.value || '上一个白天投给炸弹人的玩家，其当前生效身份同时受到炸弹伤害。',
      instruction: '多个目标属于同一同时死亡组；枪牌是否能开枪按开局配置判定。',
      tone: 'day',
    },
    'day-speech': {
      eyebrow: `第 ${game.round} 天 · 发言`,
      title: '白天发言',
      prompt: `请大家依次发言。${silenceNotice.value}`,
      instruction: '狼人可以在发言时自爆，自爆后立即入夜；开始投票后不能再自爆。',
      tone: 'day',
    },
    'old-rogue-resolve': {
      eyebrow: `第 ${game.round} 天 · 发言结束`,
      title: game.currentVictoryCandidate ? '延迟死亡产生候选胜负' : '结算老流氓状态',
      prompt: victoryCandidateReason.value || '白天发言已经结束，处理此时到期的中毒或负伤。',
      instruction: '老流氓在延迟期间仍使用当前身份；到期后才进入死亡结算窗口。',
      tone: 'day',
    },
    'day-vote': {
      eyebrow: `第 ${game.round} 天 · 放逐`,
      title: game.dayVoteTieCount === 1 ? '平票玩家 PK 重投' : '记录放逐投票',
      prompt:
        game.dayVoteTieCount === 1
          ? `只能投给 ${game.dayVoteTieCandidateSeats.join('、')} 号；PK 台上的玩家不能投票。`
          : '发言结束，现在投票，逐个记录每名玩家投给谁。',
      instruction: `${silenceNotice.value}${game.crowMarkedSeatForToday ? `${game.crowMarkedSeatForToday} 号被乌鸦诅咒，自动 +1 票；` : ''}警长的票自动按 1.5 票计算。`,
      tone: 'day',
    },
    'vote-result': {
      eyebrow: `第 ${game.round} 天 · 唱票`,
      title: game.dayVoteTieCount === 1 ? 'PK 重投唱票' : '放逐投票唱票',
      prompt: '请按下方票数，向全场宣布投票结果。',
      instruction: '记错了可以按“上一步”回去改票，已经录入的票会保留。',
      tone: 'day',
    },
    'sequence-prince-decision': {
      eyebrow: `第 ${game.round} 天 · 首次投票后`,
      title: '定序王子是否发动？',
      prompt: '发动后撤销刚才的投票结果，定序王子额外发言一次，然后重新投票。',
      instruction: '每局全局只能发动一次；同一白天的重新投票不再询问。',
      tone: 'day',
    },
    'idiot-reveal': {
      eyebrow: `第 ${game.round} 天 · 白痴被放逐`,
      title: '白痴是否翻牌？',
      prompt: '翻牌可免疫这次放逐，仍可发言但永久失去该身份的投票权。',
      instruction: '不翻牌则正常放逐死亡；非放逐死亡不能发动。',
      tone: 'day',
    },
    'day-result': {
      eyebrow: `第 ${game.round} 天 · 已记录`,
      title: nobodyExiled.value ? '本轮无人被放逐' : '放逐结果已确认',
      prompt: nobodyExiled.value
        ? '本轮无人被放逐，可以进入下一夜。'
        : '白天记录完成，可以进入下一夜或查看复盘。',
      instruction: '下牌若已接替，会在圆桌号牌上加重显示。',
      tone: 'day',
    },
    'game-over': {
      eyebrow: '上帝已结束本局',
      title:
        game.result?.winner === 'good'
          ? '好人阵营胜利'
          : game.result?.winner === 'wolf'
            ? '狼人阵营胜利'
            : game.result?.winner === 'third-party'
              ? '第三方胜利'
              : '本局平局',
      prompt: game.result ? renderGameResultReason(game.result.reason, 'zh-CN') : '本局已经结束。',
      instruction: '进入复盘查看带身份上下文的完整事件时间线。',
      tone: 'day',
    },
  }
  return content[game.step]!
})

const activeKeyForSeat = (seat: number | null) => {
  if (!seat) return []
  const identity = game.activeIdentityBySeat(seat)
  if (identity) return [dualIdentityKey(seat, identity.slot)]
  if (!game.identityConfirmed && seat === 1) return [dualIdentityKey(1, 'god')]
  return !game.identityConfirmed && game.assignments[seat] ? [dualIdentityKey(seat, 'upper')] : []
}
const selectedSeat = () => Number(selected.value[0]?.split(':')[0]) || null
const canPierceSelected = computed(() => {
  const seat = selectedSeat()
  return (
    game.step === 'wolves' &&
    !isRegisteringIdentity.value &&
    seat !== null &&
    game.canPierceSeat(seat)
  )
})
const describeDeaths = (deaths: DualIdentityDeath[]) => {
  const lostCards = new Map<number, number>()
  for (const { seat } of deaths) lostCards.set(seat, (lostCards.get(seat) ?? 0) + 1)
  const seatsLosing = (count: number) =>
    [...lostCards].filter(([, lost]) => lost === count).map(([seat]) => seat)
  const one = seatsLosing(1)
  const two = seatsLosing(2)
  const parts = [
    ...(one.length ? [`${one.join('、')} 号失去一张身份牌`] : []),
    ...(two.length ? [`${two.join('、')} 号失去两张身份牌`] : []),
  ]
  return parts.join('；')
}
/** One line per night: a self-explosion during the election can delay earlier nights. */
const dawnAnnouncements = computed(() => {
  const reports = game.nightDeathReports
  if (reports.length === 1) {
    return [{ night: game.round, text: describeDeaths(game.nightDeaths) || '昨夜是平安夜', note: '' }]
  }
  return reports.map(({ night, deaths, lastWords }) => ({
    night,
    text: `${renderNightName(night, 'zh-CN')}：${describeDeaths(deaths) || '平安夜'}`,
    note: deaths.length ? (lastWords ? '有遗言' : '没有遗言') : '',
  }))
})
const sheriffTransferSourceSeat = computed(
  () => Number(game.sheriffTransferFromIdentityKey?.split(':')[0]) || null,
)
const unavailableTargetSeats = computed(() => {
  if (game.step === 'sheriff-transfer' && sheriffTransferSourceSeat.value) {
    return [1, sheriffTransferSourceSeat.value]
  }
  return []
})
const activeIdentityLabel = (seat: number | null) => {
  if (!seat) return '本夜无人被击杀'
  const identity = game.activeIdentityBySeat(seat)
  return identity
    ? `${seat} 号${identity.slot === 'god' ? '上帝牌' : identity.slot === 'upper' ? '上牌' : '下牌'}${dualRoleById[identity.roleId].name}`
    : !game.identityConfirmed && seat === 1
      ? '1 号上帝牌（身份待同步）'
      : !game.identityConfirmed && game.assignments[seat]
        ? `${seat} 号上牌（身份待同步）`
        : `${seat} 号玩家`
}
const lockedIdentityLabel = (key: string | null, fallbackSeat: number | null) => {
  if (!key) return activeIdentityLabel(fallbackSeat)
  const [seatValue, slotValue] = key.split(':')
  const seat = Number(seatValue)
  const slot = slotValue === 'god' ? 'god' : slotValue === 'lower' ? 'lower' : 'upper'
  const roleId = slot === 'god' ? game.moderatorRole : game.assignments[seat]?.[slot]
  const slotLabel = slot === 'god' ? '上帝牌' : slot === 'upper' ? '上牌' : '下牌'
  return `${seat} 号${slotLabel}${roleId ? dualRoleById[roleId].name : '待登记身份'}`
}

const resetControls = () => {
  error.value = ''
  pierce.value = false
  withdrawingSeats.value = []
  viewedPrivateInfo.value = false
  choice.value = null
  selectedGoldBabySeats.value = game.step === 'gold-babies' ? [...game.goldBabyMarkers] : []
  if (registrationRoleId.value) {
    selected.value = game.identityKeysByRole(registrationRoleId.value)
    return
  }
  if (game.step === 'wolves') {
    selected.value = game.selections.wolfTargetIdentityKey
      ? [game.selections.wolfTargetIdentityKey]
      : activeKeyForSeat(game.selections.wolfTarget)
  } else if (game.step === 'wolf-beauty-charm') {
    selected.value = game.selections.wolfBeautyCharmTargetIdentityKey
      ? [game.selections.wolfBeautyCharmTargetIdentityKey]
      : activeKeyForSeat(game.selections.wolfBeautyCharmTarget)
  } else if (game.step === 'seer') {
    selected.value = game.selections.seerTargetIdentityKey
      ? [game.selections.seerTargetIdentityKey]
      : activeKeyForSeat(game.selections.seerTarget)
  } else if (game.step === 'witch-poison') {
    selected.value = game.selections.witchPoisonTargetIdentityKey
      ? [game.selections.witchPoisonTargetIdentityKey]
      : activeKeyForSeat(game.selections.witchPoisonTarget)
    choice.value = game.selections.witchPoisonTarget ? true : null
  } else if (game.step === 'elder') {
    selected.value = game.selections.elderTargetIdentityKey
      ? [game.selections.elderTargetIdentityKey]
      : activeKeyForSeat(game.selections.elderTarget)
  } else if (game.step === 'hidden-wolf-action') {
    selected.value = game.selections.hiddenWolfTargetIdentityKey
      ? [game.selections.hiddenWolfTargetIdentityKey]
      : activeKeyForSeat(game.selections.hiddenWolfTarget)
  } else if (game.step === 'crow') {
    selected.value = game.selections.crowTargetIdentityKey
      ? [game.selections.crowTargetIdentityKey]
      : activeKeyForSeat(game.selections.crowTarget)
  } else if (game.step === 'hidden-wolf-learn') {
    selected.value = game.selections.hiddenWolfLearnTargetIdentityKey
      ? [game.selections.hiddenWolfLearnTargetIdentityKey]
      : activeKeyForSeat(game.selections.hiddenWolfLearnTarget)
  } else selected.value = []
}

watch(
  [
    () => game.step,
    registrationRoleId,
    () => game.sheriffElection.stage,
    () => game.sheriffElection.withdrawnSeats.length,
  ],
  resetControls,
  { immediate: true },
)

const repeatPrompt = () => {
  notice.value = '主持词已保持在屏幕上，可以再念一遍。'
  window.setTimeout(() => (notice.value = ''), 1800)
}

const registerIdentity = () => {
  if (!registrationRoleId.value) return false
  if (selected.value.length !== registrationCount.value) {
    error.value = `需要选择 ${registrationCount.value} 张${registrationRole.value?.name}身份。`
    return false
  }
  const roleName = registrationRole.value!.name
  if (!game.registerRole(registrationRoleId.value, selected.value)) {
    error.value = '选中的牌位与已经登记的身份冲突，请返回上一步修正。'
    return false
  }
  notice.value = `${roleName}身份已同步，请继续当前角色环节。`
  return true
}

const requireTarget = (message: string) => {
  const seat = selectedSeat()
  if (!seat) error.value = message
  return seat
}

const continueSheriffElection = () => {
  switch (game.sheriffElection.stage) {
    case 'signup':
      return game.confirmSheriffSignup(game.sheriffElection.enrolledSeats)
    case 'speeches':
      return withdrawingSeats.value.length
        ? game.withdrawSheriffCandidates(withdrawingSeats.value)
        : game.confirmSheriffSpeeches()
    case 'vote':
      return game.submitSheriffVote(game.sheriffBallots)
    case 'result':
      return game.confirmSheriffResult()
  }
}

const continueStep = async () => {
  error.value = ''
  notice.value = ''
  if (isRegisteringIdentity.value) {
    registerIdentity()
    return
  }
  if (identityBlocked.value) {
    error.value = game.identityErrors.join('；')
    return
  }
  switch (game.step) {
    case 'night-intro':
      game.beginNight()
      break
    case 'gold-babies':
      if (!game.confirmGoldBabies(selectedGoldBabySeats.value)) {
        error.value = `请选择 1 至 ${game.config.variants.goldBabyLimit} 名金宝宝玩家。`
      }
      break
    case 'wolves': {
      game.confirmWolfTarget(selectedSeat(), canPierceSelected.value && pierce.value)
      break
    }
    case 'wolf-beauty-charm':
      if (!game.confirmWolfBeautyCharm(selectedSeat())) {
        error.value = '本局设置为狼美人不能连续两夜魅惑同一玩家。'
      }
      break
    case 'seer': {
      if (!game.isRoleActive('seer')) game.skipInactiveRole('seer')
      else {
        const seat = requireTarget('还缺 1 个查验目标。')
        if (seat) game.confirmSeerTarget(seat)
      }
      break
    }
    case 'seer-result':
      if (!viewedPrivateInfo.value) error.value = '请先查看查验结果，并向预言家示意。'
      else game.acknowledgeSeerResult()
      break
    case 'witch-info':
      if (!game.isRoleActive('witch')) game.skipInactiveRole('witch')
      else if (!viewedPrivateInfo.value) error.value = '请先查看狼刀目标。'
      else game.confirmWitchInfo()
      break
    case 'witch-save':
      if (choice.value === null) error.value = '请选择使用或不使用解药。'
      else game.confirmWitchSave(choice.value)
      break
    case 'witch-poison': {
      if (choice.value === null) error.value = '请选择是否使用毒药。'
      else {
        const seat = choice.value ? requireTarget('使用毒药还需要选择一张生效牌。') : null
        if (!choice.value || seat) game.confirmWitchPoison(seat)
      }
      break
    }
    case 'hunter-check':
      if (!game.isRoleActive('hunter')) game.skipInactiveRole('hunter')
      else game.confirmHunterCheck()
      break
    case 'wolf-king-check':
    case 'sequence-prince':
    case 'bomb':
    case 'idiot':
    case 'old-rogue':
      game.confirmFixedNightStep(
        game.step === 'wolf-king-check'
          ? 'wolf-king-status'
          : game.step === 'sequence-prince'
            ? 'sequence_prince'
            : game.step === 'old-rogue'
              ? 'old_rogue'
              : game.step,
      )
      break
    case 'hidden-wolf-action':
      if (!game.confirmHiddenWolfTarget(selectedSeat())) error.value = '隐狼尚未带刀，不能选择击杀目标。'
      break
    case 'crow':
      if (!game.isRoleActive('crow')) game.confirmCrowTarget(null)
      else if (!game.confirmCrowTarget(selectedSeat())) error.value = '乌鸦不能连续两夜诅咒同一玩家。'
      break
    case 'gravedigger':
      if (game.round > 1 && game.isRoleActive('gravedigger') && !viewedPrivateInfo.value) {
        error.value = '请先查看并向守墓人示意信息。'
      } else game.confirmGravediggerInfo()
      break
    case 'hidden-wolf-learn':
      if (!game.confirmHiddenWolfLearn(selectedSeat())) error.value = '这张牌当前不能学习，请换一名玩家或暂不学习。'
      break
    case 'elder':
      if (!game.isRoleActive('elder')) game.skipInactiveRole('elder')
      else if (!game.confirmElderTarget(selectedSeat())) error.value = '禁言长老不能连续两夜禁言同一玩家。'
      break
    case 'death-shot':
      if (!game.confirmDeathShot(selectedSeat())) error.value = '请选择一张当前生效身份，或不选目标放弃开枪。'
      break
    case 'night-resolve':
      if (game.settlementWindow?.status === 'candidate-decision') game.continueSettlement()
      else if (game.settlementWindow?.status === 'awaiting-close') game.closeSettlementWindow()
      else game.resolveNight()
      break
    case 'sheriff-election':
      if (!continueSheriffElection()) error.value = '这一步还不能继续，请检查选中的玩家和投票。'
      break
    case 'sheriff-transfer': {
      const seat = requireTarget('请选择警徽接收者，或点击“撕毁警徽”。')
      if (seat && !game.confirmSheriffTransfer(seat)) {
        error.value = '警徽不能移交给死亡警长自己的下牌，请选择其他仍可接任的玩家。'
      }
      break
    }
    case 'dawn':
      game.confirmDawn()
      break
    case 'dawn-shots':
      if (game.settlementWindow?.status === 'candidate-decision') game.continueSettlement()
      else if (game.settlementWindow?.status === 'awaiting-close') game.closeSettlementWindow()
      break
    case 'bomb-resolve':
      if (game.settlementWindow?.status === 'candidate-decision') game.continueSettlement()
      else if (game.settlementWindow?.status === 'awaiting-close') game.closeSettlementWindow()
      break
    case 'day-speech':
      game.confirmDaySpeeches()
      break
    case 'old-rogue-resolve':
      if (
        game.settlementWindow?.status === 'candidate-decision' &&
        game.settlementWindow.effects.some((effect) => effect.id.includes(':old-rogue'))
      ) game.continueSettlement()
      else if (
        game.settlementWindow?.status === 'awaiting-close' &&
        game.settlementWindow.effects.some((effect) => effect.id.includes(':old-rogue'))
      ) game.closeSettlementWindow()
      else game.resolveDueOldRogueDeaths()
      break
    case 'day-vote':
      if (!game.submitDayVote(ballots.value)) error.value = '还有玩家没有记录投票；不投的请选“弃票”。'
      break
    case 'vote-result':
      game.confirmVoteResult()
      break
    case 'sequence-prince-decision':
      if (choice.value === null) error.value = '请选择是否发动定序王子。'
      else game.confirmSequencePrince(choice.value)
      break
    case 'idiot-reveal':
      if (choice.value === null) error.value = '请选择白痴是否翻牌。'
      else game.confirmIdiotReveal(choice.value)
      break
    case 'day-result':
      if (game.settlementWindow?.phase === 'day') {
        if (game.settlementWindow.status === 'candidate-decision') game.continueSettlement()
        else if (game.settlementWindow.status === 'awaiting-close') game.closeSettlementWindow()
        else game.beginNextRound()
      } else game.beginNextRound()
      break
    case 'game-over':
      await router.push('/dual/summary')
      break
  }
}

const finishAndReview = async () => {
  if (!game.result) game.finishMock()
  await router.push('/dual/summary')
}

const canContinue = computed(() => {
  if (isRegisteringIdentity.value) {
    return selected.value.length === registrationCount.value
  }
  if (identityBlocked.value) return false
  if (game.step === 'gold-babies') {
    return (
      selectedGoldBabySeats.value.length >= 1 &&
      selectedGoldBabySeats.value.length <= game.config.variants.goldBabyLimit
    )
  }
  if (game.step === 'wolves' || game.step === 'wolf-beauty-charm') return selected.value.length <= 1
  if (['elder', 'hidden-wolf-action', 'crow', 'hidden-wolf-learn', 'death-shot'].includes(game.step)) {
    return selected.value.length <= 1
  }
  if (game.step === 'seer') return !game.isRoleActive('seer') || selected.value.length === 1
  if (['seer-result', 'witch-info'].includes(game.step)) {
    if (game.step === 'witch-info' && !game.isRoleActive('witch')) return true
    return viewedPrivateInfo.value
  }
  if (game.step === 'witch-save') return choice.value !== null
  if (game.step === 'sequence-prince-decision' || game.step === 'idiot-reveal') {
    return choice.value !== null
  }
  if (game.step === 'witch-poison') {
    return choice.value === false || (choice.value === true && selected.value.length === 1)
  }
  if (game.step === 'sheriff-transfer') return selected.value.length === 1
  if (game.step === 'sheriff-election' && game.sheriffElection.stage === 'vote') {
    return game.sheriffBallots.length === game.sheriffVoterSeats.length
  }
  if (game.step === 'day-vote') return ballots.value.length === game.dayVoteVoterSeats.length
  return true
})

const sheriffContinueLabel = computed(() => {
  const { stage, enrolledSeats, pkSeats, outcome } = game.sheriffElection
  if (stage === 'signup') {
    return enrolledSeats.length ? `确认 ${enrolledSeats.length} 人上警` : '确认无人上警'
  }
  if (stage === 'speeches') {
    if (withdrawingSeats.value.length) return `确认 ${withdrawingSeats.value.join('、')} 号退水`
    if (pkSeats.length) return '发言结束，开始重投'
    return nobodyCanVoteForSheriff.value ? '发言结束，宣布没有警长' : '发言结束，开始投票'
  }
  if (stage === 'vote') return '计票并唱票'
  if (outcome?.decision === 'pk') return '宣布完成，进入 PK 发言'
  return game.suspendedNights.length ? '宣布完成，结算前两夜效果' : '宣布完成，结算昨夜效果'
})

const continueLabel = computed(() => {
  if (isRegisteringIdentity.value) return '确认身份，继续行动'
  if (game.step === 'night-intro') return '开始夜间流程'
  if (game.step === 'gold-babies') return '确认金宝宝，进入狼人环节'
  if (game.step === 'wolves' && selected.value.length === 0) {
    return game.hasActiveWolfTeam ? '确认主动空刀' : '确认无狼空刀'
  }
  if (game.step === 'death-shot' && selected.value.length === 0) return '放弃开枪'
  if (game.step === 'sheriff-election') return sheriffContinueLabel.value
  if (game.step === 'day-vote') return '计票并唱票'
  if (game.step === 'vote-result') {
    if (game.sequencePrinceCanAct) return '唱票完成，询问定序王子'
    if (game.dayVoteRecord?.outcome === 'exile') return '唱票完成，确认放逐'
    return game.dayVoteRecord?.outcome === 'tie' && game.dayVoteRecord.stage === 'first'
      ? '唱票完成，进入 PK 重投'
      : '唱票完成，无人出局'
  }
  if (game.step === 'wolf-beauty-charm' && selected.value.length === 0) return '确认本夜空魅'
  if (game.step === 'elder' && selected.value.length === 0) return '确认本夜不禁言'
  if (game.step === 'crow' && selected.value.length === 0) return '确认本夜不诅咒'
  if (game.step === 'hidden-wolf-action' && selected.value.length === 0) return '确认隐狼空刀'
  if (game.step === 'hidden-wolf-learn' && selected.value.length === 0) return '暂不学习'
  if (game.step === 'sequence-prince-decision') return choice.value ? '发动并重新投票' : '保留投票结果'
  if (game.step === 'idiot-reveal') return choice.value ? '翻牌免疫放逐' : '不翻牌'
  if (game.step === 'bomb-resolve') {
    if (game.settlementWindow?.status === 'candidate-decision') return '不结束，继续结算'
    return '完成炸弹结算'
  }
  if (game.step === 'dawn-shots') {
    if (game.settlementWindow?.status === 'candidate-decision') return '不结束，继续结算'
    return isAdminFollowUp.value ? '完成修正后续' : '完成天亮后开枪结算'
  }
  if (game.step === 'day-speech') {
    return game.dueOldRogueDeaths.length ? '发言结束，结算老流氓' : '发言结束，开始投票'
  }
  if (game.step === 'old-rogue-resolve') {
    if (game.settlementWindow?.status === 'candidate-decision') return '不结束，继续结算'
    if (game.settlementWindow?.effects.some((effect) => effect.id.includes(':old-rogue'))) return '关闭延迟死亡窗口'
    return '结算老流氓状态'
  }
  if (game.step === 'night-resolve') {
    if (game.settlementWindow?.status === 'candidate-decision') return '不结束，继续结算'
    if (game.settlementWindow?.status === 'awaiting-close') return '关闭结算窗口'
    if (game.sheriffElectionPending) {
      return game.suspendedNights.length
        ? '回到警长竞选（暂不结算）'
        : '进入警长竞选（暂不结算）'
    }
    return '继续统一结算'
  }
  if (
    (game.step === 'seer' && !game.isRoleActive('seer')) ||
    (game.step === 'witch-info' && !game.isRoleActive('witch')) ||
    (game.step === 'hunter-check' && !game.isRoleActive('hunter')) ||
    (game.step === 'elder' && !game.isRoleActive('elder'))
  )
    return '跳过未生效身份'
  if (game.step === 'day-result') {
    if (game.settlementWindow?.status === 'candidate-decision') return '不结束，继续结算'
    if (game.settlementWindow?.status === 'awaiting-close') return '关闭白天结算窗口'
    return '进入下一夜'
  }
  if (game.step === 'game-over') return '查看完整复盘'
  return '确认并继续'
})

const tableCenterLabel = computed(() => {
  if (registrationRole.value) return `登记${registrationRole.value.name}`
  if (game.step === 'wolves') return '狼人行动'
  if (game.step === 'seer') return '预言家查验'
  if (game.step === 'wolf-beauty-charm') return '狼美人魅惑'
  if (game.step === 'elder') return '禁言目标'
  if (game.step === 'hidden-wolf-action') return '隐狼带刀'
  if (game.step === 'crow') return '乌鸦诅咒'
  if (game.step === 'hidden-wolf-learn') return '隐狼学习'
  if (game.step === 'death-shot') return '开枪目标'
  if (game.step === 'witch-poison') return '毒药目标'
  if (game.step === 'sheriff-transfer') return '移交警徽'
  return '双身份圆桌'
})

const showRoundTable = computed(
  () =>
    isRegisteringIdentity.value ||
    (game.step === 'wolves' && game.hasActiveWolfTeam) ||
    (game.step === 'wolf-beauty-charm' && game.isRoleActive('wolf_beauty')) ||
    (game.step === 'seer' && game.isRoleActive('seer')) ||
    (game.step === 'elder' && game.isRoleActive('elder')) ||
    (game.step === 'hidden-wolf-action' && game.hiddenWolfCanCarry) ||
    (game.step === 'crow' && game.isRoleActive('crow')) ||
    (game.step === 'hidden-wolf-learn' && game.isRoleActive('hidden_wolf')) ||
    game.step === 'death-shot' ||
    game.step === 'sheriff-transfer',
)

</script>

<template>
  <div class="game-page" :class="{ 'game-page--night': game.isNight }">
    <div class="game-topline">
      <span class="demo-badge">
        双身份主持 ·
        {{
          game.identityConfirmed
            ? '身份已同步'
            : `身份 ${registeredIdentityCount}/${game.config.identityCount}`
        }}
      </span>
      <div class="game-topline-tools">
        <SaveStatus :label="saveLabel" />
        <GodToolbox />
      </div>
    </div>

    <AppProgress
      :value="stepProgress[game.step]"
      :max="25"
      :label="game.isNight ? `第 ${game.round} 夜` : `第 ${game.round} 天`"
      compact
    />

    <PromptPanel
      :eyebrow="prompt.eyebrow"
      :title="prompt.title"
      :prompt="prompt.prompt"
      :instruction="prompt.instruction"
      :tone="prompt.tone"
      @repeat="repeatPrompt"
    />

    <Transition name="feedback">
      <p v-if="notice" class="success-feedback" role="status">✓ {{ notice }}</p>
    </Transition>

    <section
      v-if="game.step === 'gold-babies'"
      class="game-control gold-baby-control"
      aria-label="标记金宝宝玩家"
    >
      <div class="control-heading">
        <strong>标记金宝宝玩家</strong>
        <span
          >已选 {{ selectedGoldBabySeats.length }} /
          {{ game.config.variants.goldBabyLimit }} 人</span
        >
      </div>
      <SeatGrid
        v-model="selectedGoldBabySeats"
        :seats="goldBabySeatViews"
        :max="game.config.variants.goldBabyLimit"
        label="选择金宝宝玩家"
        layout="round-table"
        center-label="确认金宝宝"
        described-by="dual-game-error"
      />
    </section>

    <section
      v-else-if="showRoundTable"
      class="game-control"
      :aria-label="isRegisteringIdentity ? '登记当前角色身份' : '选择行动目标'"
    >
      <div class="control-heading">
        <strong>{{
          isRegisteringIdentity
            ? `登记${registrationRole?.name}身份牌`
            : '选择行动目标'
        }}</strong>
        <span v-if="isRegisteringIdentity">
          已选 {{ selected.length }} / {{ registrationCount }} 张
        </span>
        <span v-else>{{ selected.length ? `已选 ${selectedSeat()} 号` : '需要选择 1 人' }}</span>
      </div>

      <DualRoundTable
        v-model="selected"
        :mode="isRegisteringIdentity ? 'identity' : 'target'"
        :max="isRegisteringIdentity ? registrationCount : 1"
        :current-role="registrationRoleId"
        :disabled-seats="unavailableTargetSeats"
        :label="isRegisteringIdentity ? `登记${registrationRole?.name}身份` : '选择行动目标'"
        :center-label="tableCenterLabel"
        described-by="dual-game-error"
      />

      <button
        v-if="canPierceSelected"
        type="button"
        class="pierce-toggle"
        :class="{ active: pierce }"
        :aria-pressed="pierce"
        data-testid="dual-pierce"
        @click="pierce = !pierce"
      >
        <strong>{{ pierce ? '已选择刀穿' : '刀穿这名玩家' }}</strong>
        <small>同时刀死上牌和下牌；不点则只刀当前上牌</small>
      </button>
    </section>

    <IdentityReveal
      v-else-if="game.step === 'seer-result'"
      label="查验结果"
      masked-title="查验结果已遮罩"
      @reveal-change="viewedPrivateInfo = viewedPrivateInfo || $event"
    >
      <div class="private-result" data-sensitive="dual-seer-result">
        <span>{{ activeIdentityLabel(game.selections.seerTarget) }}</span>
        <strong>{{ game.seerResult?.camp === 'wolf' ? '狼人' : '好人' }}</strong>
        <small
          v-if="game.config.variants.seerRevealsRole && game.seerResult && game.seerResult.roleId"
        >
          具体身份：{{ dualRoleById[game.seerResult.roleId].name }}
        </small>
        <small v-else-if="game.config.variants.seerRevealsRole">
          具体身份将在该角色睁眼登记后同步
        </small>
        <small v-else>只展示当前生效牌的阵营</small>
      </div>
    </IdentityReveal>

    <IdentityReveal
      v-else-if="game.step === 'witch-info' && game.isRoleActive('witch')"
      label="狼刀目标"
      masked-title="狼刀信息已遮罩"
      @reveal-change="viewedPrivateInfo = viewedPrivateInfo || $event"
    >
      <div class="private-result" data-sensitive="dual-wolf-target">
        <span>今晚狼刀目标</span>
        <strong>{{
          lockedIdentityLabel(game.selections.wolfTargetIdentityKey, game.selections.wolfTarget)
        }}</strong>
        <small>只向当前生效的女巫示意</small>
      </div>
    </IdentityReveal>

    <IdentityReveal
      v-else-if="game.step === 'gravedigger' && game.round > 1 && game.isRoleActive('gravedigger')"
      label="守墓人信息"
      masked-title="上一张放逐牌的阵营已遮罩"
      @reveal-change="viewedPrivateInfo = viewedPrivateInfo || $event"
    >
      <div class="private-result" data-sensitive="dual-gravedigger-result">
        <span>{{
          game.gravediggerResult
            ? lockedIdentityLabel(game.gravediggerResult.identityKey, null)
            : '上一个白天没有实际放逐身份'
        }}</span>
        <strong v-if="game.gravediggerResult">{{
          game.gravediggerResult.camp === 'wolf' ? '狼人' : '好人'
        }}</strong>
        <small>只向当前生效的守墓人示意</small>
      </div>
    </IdentityReveal>

    <section v-else-if="game.step === 'witch-save'" class="choice-panel" aria-label="解药选择">
      <button
        type="button"
        :class="{ active: choice === true }"
        :disabled="!game.antidoteAvailable"
        @click="choice = true"
      >
        <span class="choice-mark">+</span
        ><span
          ><strong>使用解药</strong
          ><small>{{
            game.antidoteAvailable ? '当前女巫身份剩余 1 瓶' : '当前女巫身份已无解药'
          }}</small></span
        >
      </button>
      <button type="button" :class="{ active: choice === false }" @click="choice = false">
        <span class="choice-mark">×</span
        ><span><strong>不使用</strong><small>保留解药</small></span>
      </button>
    </section>

    <section v-else-if="game.step === 'witch-poison'" class="choice-stack" aria-label="毒药选择">
      <div class="choice-panel">
        <button
          type="button"
          :class="{ active: choice === true }"
          :disabled="
            !game.poisonAvailable ||
            (game.selections.witchSave === true && !game.config.variants.witchCanUseBothPotions)
          "
          @click="choice = true"
        >
          <span class="choice-mark">!</span
          ><span
            ><strong>使用毒药</strong
            ><small>{{
              game.selections.witchSave === true && !game.config.variants.witchCanUseBothPotions
                ? '本局禁止同夜双药'
                : game.poisonAvailable
                  ? '当前女巫身份剩余 1 瓶；还需选择目标'
                  : '当前女巫身份已无毒药'
            }}</small></span
          >
        </button>
        <button
          type="button"
          :class="{ active: choice === false }"
          @click="((choice = false), (selected = []))"
        >
          <span class="choice-mark">×</span
          ><span><strong>不使用</strong><small>保留毒药</small></span>
        </button>
      </div>
      <DualRoundTable
        v-if="choice === true"
        v-model="selected"
        mode="target"
        :max="1"
        label="选择毒药目标"
        center-label="毒药目标"
        described-by="dual-game-error"
      />
    </section>

    <section
      v-else-if="game.step === 'sequence-prince-decision' || game.step === 'idiot-reveal'"
      class="choice-panel"
      :aria-label="game.step === 'sequence-prince-decision' ? '定序王子技能选择' : '白痴翻牌选择'"
    >
      <button type="button" :class="{ active: choice === true }" @click="choice = true">
        <span class="choice-mark">✓</span>
        <span>
          <strong>{{ game.step === 'sequence-prince-decision' ? '发动技能' : '翻牌' }}</strong>
          <small>{{ game.step === 'sequence-prince-decision' ? '撤销本次结果并重新投票' : '免疫放逐并失去投票权' }}</small>
        </span>
      </button>
      <button type="button" :class="{ active: choice === false }" @click="choice = false">
        <span class="choice-mark">×</span>
        <span>
          <strong>{{ game.step === 'sequence-prince-decision' ? '不发动' : '不翻牌' }}</strong>
          <small>保留当前投票结果</small>
        </span>
      </button>
    </section>

    <section v-else-if="identityBlocked" class="mock-warning" role="alert">
      <strong>这次抽牌需要调整</strong>
      <p>{{ game.identityErrors.join('；') }}</p>
      <AppButton variant="danger" @click="game.resetIdentities">重新确认金宝宝与身份</AppButton>
    </section>

    <section v-else-if="game.step === 'hunter-check'" class="resolution-card hunter-check-card">
      <span class="resolution-icon" aria-hidden="true">H</span>
      <div>
        <strong>{{ game.isRoleActive('hunter') ? '猎人身份已同步' : '猎人下牌尚未启用' }}</strong>
        <p>
          {{
            game.isRoleActive('hunter')
              ? '确认当前生效的猎人已收到技能状态手势。'
              : '本夜跳过猎人技能。'
          }}
        </p>
      </div>
    </section>

    <section v-else-if="game.step === 'elder'" class="resolution-card">
      <span class="resolution-icon" aria-hidden="true">禁</span>
      <div>
        <strong>{{
          game.isRoleActive('elder') ? '禁言长老身份已同步' : '禁言长老下牌尚未启用'
        }}</strong>
        <p>
          {{
            game.isRoleActive('elder')
              ? '请在圆桌选择禁言目标，也可空选。'
              : '本夜跳过禁言长老技能。'
          }}
        </p>
      </div>
    </section>

    <section
      v-else-if="
        ['wolf-beauty-charm', 'hidden-wolf-action', 'crow', 'gravedigger', 'hidden-wolf-learn'].includes(game.step)
      "
      class="resolution-card"
    >
      <span class="resolution-icon" aria-hidden="true">夜</span>
      <div>
        <strong>当前身份本夜无可执行目标</strong>
        <p>保留完整主持词后，确认继续即可。</p>
      </div>
    </section>

    <section
      v-else-if="fixedPlaceholderStepLabels[game.step]"
      class="resolution-card"
      data-testid="dual-fixed-night-step"
    >
      <span class="resolution-icon" aria-hidden="true">{{
        fixedPlaceholderStepLabels[game.step]?.slice(0, 1) ?? '夜'
      }}</span>
      <div>
        <strong>{{ fixedPlaceholderStepLabels[game.step] }}主持步骤</strong>
        <p>
          {{
            game.round === 1
              ? '身份登记完成后保留正式夜序；未定技能细节暂不自动执行。'
              : '主持词保持一致，不因身份是否仍生效而自动跳过。'
          }}
        </p>
      </div>
    </section>

    <section v-else-if="game.step === 'night-resolve'" class="resolution-card">
      <span class="resolution-icon" aria-hidden="true">{{
        game.currentVictoryCandidate ? '!' : '✓'
      }}</span>
      <div>
        <strong>{{ game.currentVictoryCandidate ? '候选胜负等待判断' : '夜间信息已收齐' }}</strong>
        <p v-if="game.currentVictoryCandidate">{{ victoryCandidateReason }}</p>
        <p v-else-if="game.settlementWindow?.status === 'awaiting-close'">
          所有效果均已记录。窗口关闭前，待死亡身份的下牌仍不会启用。
        </p>
        <p v-else>点击下方按钮按狼刀、解药、毒药顺序执行锁定身份效果。</p>
      </div>
    </section>

    <section
      v-else-if="game.step === 'dawn-shots' || game.step === 'bomb-resolve' || game.step === 'old-rogue-resolve'"
      class="resolution-card resolution-card--day"
    >
      <span class="resolution-icon" aria-hidden="true">{{
        game.step === 'dawn-shots' ? '枪' : game.step === 'bomb-resolve' ? '炸' : '赖'
      }}</span>
      <div>
        <strong>{{ game.currentVictoryCandidate ? '候选胜负等待判断' : '技能结算进行中' }}</strong>
        <p v-if="game.currentVictoryCandidate">{{ victoryCandidateReason }}</p>
        <p v-else-if="game.settlementWindow?.status === 'awaiting-close'">效果已结算，可以关闭窗口并继续白天流程。</p>
        <p v-else>确认后按顺序处理技能效果。</p>
      </div>
    </section>

    <DualSheriffElection
      v-else-if="game.step === 'sheriff-election'"
      v-model:withdrawing="withdrawingSeats"
      described-by="dual-game-error"
    />

    <section v-else-if="game.step === 'day-speech'" class="resolution-card resolution-card--day">
      <span class="resolution-icon" aria-hidden="true">言</span>
      <div>
        <strong>白天发言进行中</strong>
        <p>{{ silenceNotice || '今天没有人被禁言。' }}</p>
      </div>
    </section>

    <section v-else-if="game.step === 'day-vote'" class="game-control" aria-label="记录放逐投票">
      <DualBallotBoard
        v-model="ballots"
        :seats="dayVoteSeatViews"
        :voter-seats="game.dayVoteVoterSeats"
        :candidate-seats="game.dayVoteCandidateSeats"
        :tally="game.tallyBallots(ballots)"
        center-label="放逐投票"
        described-by="dual-game-error"
      />
    </section>

    <section
      v-else-if="game.step === 'vote-result'"
      class="dawn-result vote-announcement"
      aria-live="polite"
    >
      <span>请唱票</span>
      <strong data-testid="dual-vote-announcement">{{ voteAnnouncement }}</strong>
    </section>

    <section v-else-if="game.step === 'dawn'" class="dawn-result" aria-live="polite">
      <svg viewBox="0 0 90 90" aria-hidden="true">
        <circle cx="45" cy="45" r="19" />
        <path d="M45 5v13M45 72v13M5 45h13M72 45h13M17 17l9 9M64 64l9 9M73 17l-9 9M26 64l-9 9" />
      </svg>
      <span>请向全场宣布</span>
      <template v-for="{ night, text, note } in dawnAnnouncements" :key="night">
        <strong data-testid="dual-dawn-announcement">{{ text }}</strong>
        <b v-if="note">{{ note }}</b>
      </template>
      <small>现场不公开具体身份与死亡原因</small>
    </section>

    <section v-else-if="game.step === 'day-result'" class="resolution-card resolution-card--day">
      <span class="resolution-icon" aria-hidden="true">{{ nobodyExiled ? '无' : game.selections.exileTarget }}</span>
      <div>
        <strong>{{ game.currentVictoryCandidate ? '放逐产生候选胜负' : nobodyExiled ? voteAnnouncement : '放逐结果已同步' }}</strong>
        <p v-if="game.currentVictoryCandidate">{{ victoryCandidateReason }}</p>
        <p v-else-if="nobodyExiled">本轮不产生放逐死亡，夜间流程将正常继续。</p>
        <p v-else-if="game.settlementWindow?.status === 'awaiting-close'">
          放逐身份处于待死亡状态；关闭白天窗口后才会启用下牌。
        </p>
        <p v-else>结算窗口已关闭，符合条件的下牌现已接替生效。</p>
      </div>
    </section>

    <DualSelfExplode v-if="isSpeechTime" />

    <p v-if="error" id="dual-game-error" class="form-error" role="alert">{{ error }}</p>

    <DualVoteTally
      v-if="showVoteTally && game.dayVoteRecord"
      :record="game.dayVoteRecord"
      :title="game.dayVoteRecord.stage === 'pk' ? 'PK 重投票数' : '投票结果'"
    />

    <EndGamePanel
      v-if="!game.result && (game.decisiveVictory || game.currentVictoryCandidate)"
    />

    <div class="sticky-actions sticky-actions--game">
      <AppButton
        variant="quiet"
        :disabled="game.history.length === 0"
        data-testid="dual-undo"
        @click="game.undo"
        >上一步</AppButton
      >
      <AppButton
        v-if="game.step === 'sheriff-transfer'"
        variant="secondary"
        @click="game.confirmSheriffTransfer(null)"
        >撕毁警徽</AppButton
      >
      <AppButton
        v-if="game.step === 'day-result' && game.settlementWindow?.status === 'closed'"
        variant="secondary"
        @click="finishAndReview"
        >结束并复盘</AppButton
      >
      <AppButton data-testid="dual-continue" :disabled="!canContinue" @click="continueStep">{{
        continueLabel
      }}</AppButton>
    </div>
  </div>
</template>
