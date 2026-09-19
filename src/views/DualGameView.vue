<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import AppProgress from '@/components/common/AppProgress.vue'
import SaveStatus from '@/components/common/SaveStatus.vue'
import DualRoundTable from '@/components/dual/DualRoundTable.vue'
import IdentityReveal from '@/components/game/IdentityReveal.vue'
import PromptPanel from '@/components/game/PromptPanel.vue'
import SeatGrid from '@/components/game/SeatGrid.vue'
import type { DualGameStep, DualPlayerIdentitySlot, DualRoleId } from '@/domain/dualGame'
import { dualIdentityKey } from '@/domain/dualGame'
import type { SeatView } from '@/domain/game'
import { dualRoleById, dualRoleOrder, dualWolfRoleIds } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'

const game = useDualGameStore()
const router = useRouter()
const selected = ref<string[]>([])
const selectedGoldBabySeats = ref<number[]>([])
const choice = ref<boolean | null>(null)
const viewedPrivateInfo = ref(false)
const error = ref('')
const notice = ref('')
const adminSeat = ref(1)
const adminSlot = ref<DualPlayerIdentitySlot>('upper')
const adminRole = ref<DualRoleId>('villager')
const adminAlive = ref(true)

const registrationRoleId = computed<DualRoleId | null>(() => {
  const roleIds: DualRoleId[] =
    game.step === 'wolves'
      ? dualWolfRoleIds
      : game.step === 'seer'
        ? ['seer']
        : game.step === 'witch-info'
          ? ['witch']
          : game.step === 'hunter-check'
            ? ['hunter']
            : game.step === 'elder'
              ? ['elder']
              : []
  return (
    roleIds.find((roleId) => game.identityCountByRole(roleId) !== game.config.roleCounts[roleId]) ??
    null
  )
})
const registrationRole = computed(() =>
  registrationRoleId.value ? dualRoleById[registrationRoleId.value] : null,
)
const registrationCount = computed(() =>
  registrationRoleId.value ? game.config.roleCounts[registrationRoleId.value] : 0,
)
const isRegisteringIdentity = computed(() => Boolean(registrationRoleId.value))
const registeredIdentityCount = computed(() =>
  dualRoleOrder.reduce((total, roleId) => total + game.identityCountByRole(roleId), 0),
)
const allSpecialRolesRegistered = computed(() =>
  dualRoleOrder
    .filter((roleId) => roleId !== 'villager')
    .every((roleId) => game.identityCountByRole(roleId) === game.config.roleCounts[roleId]),
)
const identityBlocked = computed(
  () => allSpecialRolesRegistered.value && !game.identityConfirmed && !registrationRoleId.value,
)
const goldBabySeatViews = computed<SeatView[]>(() => game.playerSeats.map((number) => ({ number })))

const stepProgress: Record<DualGameStep, number> = {
  'night-intro': 1,
  'gold-babies': 2,
  wolves: 3,
  seer: 4,
  'seer-result': 5,
  'witch-info': 6,
  'witch-save': 7,
  'witch-poison': 8,
  'hunter-check': 9,
  elder: 10,
  'night-resolve': 11,
  'sheriff-election': 12,
  dawn: 13,
  'day-vote': 14,
  'day-result': 15,
  'game-over': 16,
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
  const content: Record<
    DualGameStep,
    { eyebrow: string; title: string; prompt: string; instruction: string; tone: 'night' | 'day' }
  > = {
    'night-intro': {
      eyebrow: `第 ${game.round} 夜 · 准备`,
      title: '天黑请闭眼',
      prompt: '请确认所有玩家已经闭眼。角色第一次睁眼时，我们同步登记上下身份。',
      instruction: '无需提前登记身份；之后每次登记都紧接该角色当晚的行动。',
      tone: 'night',
    },
    'gold-babies': {
      eyebrow: '第一夜 · 金宝宝确认',
      title: '金宝宝请睁眼',
      prompt: '请金宝宝睁眼互认，上帝同步标记他们的座位。',
      instruction: `点击整张玩家号牌；1号上帝不参与，至少选择1人且最多选择 ${game.config.rules.goldBabyLimit} 人。`,
      tone: 'night',
    },
    wolves: {
      eyebrow: `第 ${game.round} 夜 · 狼人`,
      title: game.hasActiveWolf ? '狼人请选择击杀目标' : '本夜没有生效狼人',
      prompt: game.hasActiveWolf ? '请选择今晚要击杀的玩家。' : '所有存活狼牌都在下牌，本夜空刀。',
      instruction: '只能点选玩家当前生效的半张号牌；下牌狼人尚未启用时不参与行动。',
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
      instruction: '药剂效果只作用于目标当前生效牌。',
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
      title: game.isRoleActive('elder') ? '确认禁言长老状态' : '本夜没有生效禁言长老',
      prompt: game.isRoleActive('elder')
        ? '禁言长老请确认身份。'
        : '禁言长老只登记在未启用的下牌，本夜不行动。',
      instruction: '禁言目标和持续时间尚未定稿，本演示暂不自动选择目标。',
      tone: 'night',
    },
    'night-resolve': {
      eyebrow: `第 ${game.round} 夜 · 统一结算`,
      title: '所有人请闭眼',
      prompt: '夜间身份与行动已经记录，现在按顺序结算。',
      instruction: '先结算狼刀，再结算毒药；每个结算点都会检查胜负。',
      tone: 'night',
    },
    'sheriff-election': {
      eyebrow: '第一天 · 警长竞选',
      title: '记录警长结果',
      prompt: '请选择最终获得警徽的玩家。',
      instruction: '首夜死亡信息暂不公布；可选择警徽流失。',
      tone: 'day',
    },
    dawn: {
      eyebrow: `第 ${game.round} 天 · 天亮`,
      title: '天亮了，请睁眼',
      prompt: '请按屏幕结果，向全场公布昨夜信息。',
      instruction: '现场不公开死亡身份；身份信息只保留在主持和复盘界面。',
      tone: 'day',
    },
    'day-vote': {
      eyebrow: `第 ${game.round} 天 · 放逐`,
      title: '记录最终放逐',
      prompt: '线下发言与投票完成后，选择最终被放逐的玩家。',
      instruction: '圆桌上的相对位置也将用于后续死左死右、警左警右发言顺序。',
      tone: 'day',
    },
    'day-result': {
      eyebrow: `第 ${game.round} 天 · 已记录`,
      title: '放逐结果已确认',
      prompt: '白天记录完成，可以进入下一夜或查看复盘。',
      instruction: '下牌若已接替，会在圆桌号牌上加重显示。',
      tone: 'day',
    },
    'game-over': {
      eyebrow: '胜负条件已触发',
      title: game.result?.winner === 'good' ? '好人阵营胜利' : '狼人阵营胜利',
      prompt: game.result?.reason ?? '本局已经结束。',
      instruction: '进入复盘查看带身份上下文的完整事件时间线。',
      tone: 'day',
    },
  }
  return content[game.step]
})

const activeKeyForSeat = (seat: number | null) => {
  if (!seat) return []
  const identity = game.activeIdentityBySeat(seat)
  if (identity) return [dualIdentityKey(seat, identity.slot)]
  if (!game.identityConfirmed && seat === 1) return [dualIdentityKey(1, 'god')]
  return !game.identityConfirmed && game.assignments[seat] ? [dualIdentityKey(seat, 'upper')] : []
}
const selectedSeat = () => Number(selected.value[0]?.split(':')[0]) || null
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

const resetControls = () => {
  error.value = ''
  viewedPrivateInfo.value = false
  choice.value = null
  selectedGoldBabySeats.value = game.step === 'gold-babies' ? [...game.goldBabyMarkers] : []
  if (registrationRoleId.value) {
    selected.value = game.identityKeysByRole(registrationRoleId.value)
    return
  }
  if (game.step === 'wolves') selected.value = activeKeyForSeat(game.selections.wolfTarget)
  else if (game.step === 'seer') selected.value = activeKeyForSeat(game.selections.seerTarget)
  else if (game.step === 'witch-poison') {
    selected.value = activeKeyForSeat(game.selections.witchPoisonTarget)
    choice.value = game.selections.witchPoisonTarget ? true : null
  } else if (game.step === 'day-vote')
    selected.value = activeKeyForSeat(game.selections.exileTarget)
  else selected.value = []
}

watch([() => game.step, registrationRoleId], resetControls, { immediate: true })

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
        error.value = `请选择 1 至 ${game.config.rules.goldBabyLimit} 名金宝宝玩家。`
      }
      break
    case 'wolves': {
      const seat = game.hasActiveWolf ? requireTarget('还缺 1 个狼刀目标。') : null
      if (!game.hasActiveWolf || seat) game.confirmWolfTarget(seat)
      break
    }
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
    case 'elder':
      if (!game.isRoleActive('elder')) game.skipInactiveRole('elder')
      else game.confirmElderAction()
      break
    case 'night-resolve':
      game.resolveNight()
      break
    case 'sheriff-election': {
      const seat = requireTarget('请选择警长，或点击“警徽流失”。')
      if (seat) game.confirmSheriff(seat)
      break
    }
    case 'dawn':
      game.confirmDawn()
      break
    case 'day-vote': {
      const seat = requireTarget('还缺最终放逐玩家。')
      if (seat) game.confirmExile(seat)
      break
    }
    case 'day-result':
      game.beginNextRound()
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
      selectedGoldBabySeats.value.length <= game.config.rules.goldBabyLimit
    )
  }
  if (game.step === 'wolves') return !game.hasActiveWolf || selected.value.length === 1
  if (game.step === 'seer') return !game.isRoleActive('seer') || selected.value.length === 1
  if (['seer-result', 'witch-info'].includes(game.step)) {
    if (game.step === 'witch-info' && !game.isRoleActive('witch')) return true
    return viewedPrivateInfo.value
  }
  if (game.step === 'witch-save') return choice.value !== null
  if (game.step === 'witch-poison') {
    return choice.value === false || (choice.value === true && selected.value.length === 1)
  }
  if (game.step === 'sheriff-election' || game.step === 'day-vote') {
    return selected.value.length === 1
  }
  return true
})

const continueLabel = computed(() => {
  if (isRegisteringIdentity.value) return '确认身份，继续行动'
  if (game.step === 'night-intro') return '开始夜间流程'
  if (game.step === 'gold-babies') return '确认金宝宝，进入狼人环节'
  if (game.step === 'wolves' && !game.hasActiveWolf) return '确认本夜空刀'
  if (game.step === 'night-resolve') return '生成天亮结果'
  if (
    (game.step === 'seer' && !game.isRoleActive('seer')) ||
    (game.step === 'witch-info' && !game.isRoleActive('witch')) ||
    (game.step === 'hunter-check' && !game.isRoleActive('hunter')) ||
    (game.step === 'elder' && !game.isRoleActive('elder'))
  )
    return '跳过未生效身份'
  if (game.step === 'day-result') return '进入下一夜'
  if (game.step === 'game-over') return '查看完整复盘'
  return '确认并继续'
})

const tableCenterLabel = computed(() => {
  if (registrationRole.value) return `登记${registrationRole.value.name}`
  if (game.step === 'wolves') return '狼人行动'
  if (game.step === 'seer') return '预言家查验'
  if (game.step === 'witch-poison') return '毒药目标'
  if (game.step === 'sheriff-election') return '警长结果'
  if (game.step === 'day-vote') return '白天放逐'
  return '双身份圆桌'
})

const showRoundTable = computed(
  () =>
    isRegisteringIdentity.value ||
    (game.step === 'wolves' && game.hasActiveWolf) ||
    (game.step === 'seer' && game.isRoleActive('seer')) ||
    game.step === 'sheriff-election' ||
    game.step === 'day-vote',
)

const applyAdminChange = () => {
  game.adminUpdateIdentity(adminSeat.value, adminSlot.value, adminRole.value, adminAlive.value)
  notice.value = 'Super Admin 修正已写入事件记录。'
}
</script>

<template>
  <div class="game-page" :class="{ 'game-page--night': game.isNight }">
    <div class="game-topline">
      <span class="demo-badge">
        双身份演示 ·
        {{
          game.identityConfirmed
            ? '身份已同步'
            : `身份 ${registeredIdentityCount}/${game.config.identityCount}`
        }}
      </span>
      <SaveStatus />
    </div>

    <AppProgress
      :value="stepProgress[game.step]"
      :max="16"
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
          >已选 {{ selectedGoldBabySeats.length }} / {{ game.config.rules.goldBabyLimit }} 人</span
        >
      </div>
      <SeatGrid
        v-model="selectedGoldBabySeats"
        :seats="goldBabySeatViews"
        :max="game.config.rules.goldBabyLimit"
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
          isRegisteringIdentity ? `登记${registrationRole?.name}身份牌` : '选择行动目标'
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
        :label="isRegisteringIdentity ? `登记${registrationRole?.name}身份` : '选择行动目标'"
        :center-label="tableCenterLabel"
        described-by="dual-game-error"
      />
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
          v-if="game.config.rules.seerRevealsRole && game.seerResult && game.seerResult.roleId"
        >
          具体身份：{{ dualRoleById[game.seerResult.roleId].name }}
        </small>
        <small v-else-if="game.config.rules.seerRevealsRole">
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
        <strong>{{ activeIdentityLabel(game.selections.wolfTarget) }}</strong>
        <small>只向当前生效的女巫示意</small>
      </div>
    </IdentityReveal>

    <section v-else-if="game.step === 'witch-save'" class="choice-panel" aria-label="解药选择">
      <button type="button" :class="{ active: choice === true }" @click="choice = true">
        <span class="choice-mark">+</span
        ><span><strong>使用解药</strong><small>救下当前生效牌</small></span>
      </button>
      <button type="button" :class="{ active: choice === false }" @click="choice = false">
        <span class="choice-mark">×</span
        ><span><strong>不使用</strong><small>保留解药</small></span>
      </button>
    </section>

    <section v-else-if="game.step === 'witch-poison'" class="choice-stack" aria-label="毒药选择">
      <div class="choice-panel">
        <button type="button" :class="{ active: choice === true }" @click="choice = true">
          <span class="choice-mark">!</span
          ><span><strong>使用毒药</strong><small>还需选择目标</small></span>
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
              ? '技能目标细则尚未定稿，本演示先记录身份并继续结算。'
              : '本夜跳过禁言长老技能。'
          }}
        </p>
      </div>
    </section>

    <section v-else-if="game.step === 'night-resolve'" class="resolution-card">
      <span class="resolution-icon" aria-hidden="true">✓</span>
      <div>
        <strong>夜间信息已收齐</strong>
        <p>点击下方按钮按狼刀、毒药顺序更新上下牌状态。</p>
      </div>
    </section>

    <section v-else-if="game.step === 'dawn'" class="dawn-result" aria-live="polite">
      <svg viewBox="0 0 90 90" aria-hidden="true">
        <circle cx="45" cy="45" r="19" />
        <path d="M45 5v13M45 72v13M5 45h13M72 45h13M17 17l9 9M64 64l9 9M73 17l-9 9M26 64l-9 9" />
      </svg>
      <span>请向全场宣布</span>
      <strong>{{
        game.nightDeaths.length
          ? `${[...new Set(game.nightDeaths.map((death) => death.seat))].join('、')} 号失去一张身份牌`
          : '昨夜是平安夜'
      }}</strong>
      <small>现场不公开具体身份与死亡原因</small>
    </section>

    <section v-else-if="game.step === 'day-result'" class="resolution-card resolution-card--day">
      <span class="resolution-icon" aria-hidden="true">{{ game.selections.exileTarget }}</span>
      <div>
        <strong>放逐结果已同步</strong>
        <p>圆桌已加重显示接替生效的下牌。</p>
      </div>
    </section>

    <details class="dual-admin-panel">
      <summary><strong>Super Admin 修正</strong><span>修改后自动写入复盘</span></summary>
      <div class="dual-admin-fields">
        <label
          >座位<input
            v-model.number="adminSeat"
            type="number"
            min="1"
            :max="game.config.participantCount"
        /></label>
        <label
          >牌位<select v-model="adminSlot" :disabled="adminSeat === 1">
            <option v-if="adminSeat === 1" value="upper">上帝单牌</option>
            <template v-else>
              <option value="upper">上牌</option>
              <option value="lower">下牌</option>
            </template>
          </select></label
        >
        <label
          >身份<select v-model="adminRole">
            <option v-for="roleId in dualRoleOrder" :key="roleId" :value="roleId">
              {{ dualRoleById[roleId].name }}
            </option>
          </select></label
        >
        <label
          >状态<select v-model="adminAlive">
            <option :value="true">存活</option>
            <option :value="false">死亡</option>
          </select></label
        >
        <AppButton variant="danger" @click="applyAdminChange">应用并记录</AppButton>
      </div>
    </details>

    <p v-if="error" id="dual-game-error" class="form-error" role="alert">{{ error }}</p>

    <div class="sticky-actions sticky-actions--game">
      <AppButton
        variant="quiet"
        :disabled="game.history.length === 0"
        data-testid="dual-undo"
        @click="game.undo"
        >上一步</AppButton
      >
      <AppButton
        v-if="game.step === 'sheriff-election'"
        variant="secondary"
        @click="game.confirmSheriff(null)"
        >警徽流失</AppButton
      >
      <AppButton v-if="game.step === 'day-result'" variant="secondary" @click="finishAndReview"
        >结束并复盘</AppButton
      >
      <AppButton data-testid="dual-continue" :disabled="!canContinue" @click="continueStep">{{
        continueLabel
      }}</AppButton>
    </div>
  </div>
</template>
