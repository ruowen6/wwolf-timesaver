<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import AppProgress from '@/components/common/AppProgress.vue'
import SaveStatus from '@/components/common/SaveStatus.vue'
import IdentityReveal from '@/components/game/IdentityReveal.vue'
import PromptPanel from '@/components/game/PromptPanel.vue'
import SeatGrid from '@/components/game/SeatGrid.vue'
import type { RoleId, SeatView } from '@/domain/game'
import { seatNumbers } from '@/domain/game'
import { roleById } from '@/mocks/demoBoard'
import { useGameStore } from '@/stores/game'

const game = useGameStore()
const router = useRouter()
const selected = ref<number[]>([])
const choice = ref<boolean | null>(null)
const viewedPrivateInfo = ref(false)
const error = ref('')
const notice = ref('')

const step = computed(() => game.currentStepContent)
const registrationRoleId = computed<Exclude<RoleId, 'villager'> | null>(() => {
  if (game.demoStep === 'wolves') return 'wolf'
  if (game.demoStep === 'seer') return 'seer'
  if (game.demoStep === 'witch-info') return 'witch'
  if (game.demoStep === 'hunter-check') return 'hunter'
  return null
})
const registrationRole = computed(() =>
  registrationRoleId.value ? roleById[registrationRoleId.value] : null,
)
const registrationRoleCount = computed(() =>
  registrationRoleId.value ? game.config.roleCounts[registrationRoleId.value] : 0,
)
const isRegisteringIdentity = computed(
  () =>
    Boolean(registrationRole.value) &&
    game.assignedSeatsByRole(registrationRoleId.value!).length !== registrationRoleCount.value,
)
const identitySeats = computed<SeatView[]>(() =>
  seatNumbers(game.config.playerCount).map((number) => {
    const assignedRole = game.assignments[number]
    return {
      number,
      assignedRole,
      assignedLabel: assignedRole ? roleById[assignedRole].name : undefined,
      unavailableReason: assignedRole ? `${roleById[assignedRole].name}已登记` : undefined,
    }
  }),
)
const seats = computed<SeatView[]>(() =>
  seatNumbers(game.config.playerCount).map((number) => ({
    number,
    assignedRole: game.assignments[number],
    assignedLabel: game.assignments[number] ? roleById[game.assignments[number]!].name : undefined,
    dead: game.deadSeats.includes(number),
    unavailableReason: game.deadSeats.includes(number) ? '该玩家已离场' : undefined,
  })),
)
const promptText = computed(() => {
  if (!isRegisteringIdentity.value || !registrationRole.value) return step.value.prompt
  if (registrationRoleId.value === 'wolf')
    return `狼人请确认同伴。先登记当前睁眼的 ${registrationRoleCount.value} 名普通狼人。`
  return `先登记当前睁眼的${registrationRole.value.name}，随后原地继续行动。`
})
const instructionText = computed(() => {
  if (!isRegisteringIdentity.value || !registrationRole.value) return step.value.instruction
  return `选择 ${registrationRoleCount.value} 个未登记座位。确认后不会叫角色闭眼。`
})
const tableCenterLabel = computed(() => {
  if (isRegisteringIdentity.value) return `登记${registrationRole.value?.name ?? ''}`
  if (game.demoStep === 'wolves') return '狼人行动'
  if (game.demoStep === 'seer') return '预言家查验'
  if (game.demoStep === 'witch-poison') return '毒药目标'
  if (game.demoStep === 'day-exile') return '白天放逐'
  return '圆桌座位'
})

const dawnText = computed(() =>
  game.deadSeats.length ? `昨夜 ${game.deadSeats.join('、')} 号玩家离场` : '昨夜是平安夜',
)

const resetControls = () => {
  error.value = ''
  notice.value = ''
  viewedPrivateInfo.value = false
  if (isRegisteringIdentity.value && registrationRoleId.value) {
    selected.value = game.assignedSeatsByRole(registrationRoleId.value)
    choice.value = null
    return
  }
  switch (game.demoStep) {
    case 'wolves':
      selected.value = game.selections.wolfTarget ? [game.selections.wolfTarget] : []
      break
    case 'seer':
      selected.value = game.selections.seerTarget ? [game.selections.seerTarget] : []
      break
    case 'witch-antidote':
      choice.value = game.selections.witchSave
      selected.value = []
      break
    case 'witch-poison':
      choice.value = game.selections.witchPoison
      selected.value = game.selections.witchPoisonTarget ? [game.selections.witchPoisonTarget] : []
      break
    case 'day-exile':
      selected.value = game.selections.exileTarget ? [game.selections.exileTarget] : []
      break
    default:
      selected.value = []
      choice.value = null
  }
}

watch(() => game.demoStep, resetControls, { immediate: true })

const repeatPrompt = () => {
  notice.value = '主持词已保持在屏幕上，可以再念一遍。'
  window.setTimeout(() => (notice.value = ''), 1800)
}

const requireSeat = (message: string): number | null => {
  const seat = selected.value[0] ?? null
  if (!seat) error.value = message
  return seat
}

const continueStep = async () => {
  error.value = ''
  if (isRegisteringIdentity.value && registrationRoleId.value && registrationRole.value) {
    if (selected.value.length !== registrationRoleCount.value) {
      error.value = `还需要选择 ${registrationRoleCount.value - selected.value.length} 个${registrationRole.value.name}座位。`
      return
    }
    if (game.registerNightRole(registrationRoleId.value, selected.value)) {
      notice.value = `${registrationRole.value.name}身份已同步，请继续当前角色的行动。`
      selected.value = []
      viewedPrivateInfo.value = false
    }
    return
  }
  switch (game.demoStep) {
    case 'night-intro':
      game.confirmNightIntro()
      break
    case 'wolves': {
      const seat = requireSeat('还缺 1 个袭击目标。请选择一个存活座位。')
      if (seat) game.confirmWolfTarget(seat)
      break
    }
    case 'seer': {
      const seat = requireSeat('还缺 1 个查验目标。请选择一个存活座位。')
      if (seat) game.confirmSeerTarget(seat)
      break
    }
    case 'seer-result':
      if (!viewedPrivateInfo.value) {
        error.value = '请先查看查验结果，并向预言家示意。'
      } else game.confirmSeerResultSeen()
      break
    case 'witch-info':
      if (!viewedPrivateInfo.value) error.value = '请先查看模拟狼刀目标。'
      else game.confirmWitchInfo()
      break
    case 'witch-antidote':
      if (choice.value === null) error.value = '请选择使用或不使用解药。'
      else game.confirmWitchSave(choice.value)
      break
    case 'witch-poison': {
      if (choice.value === null) {
        error.value = '请选择是否使用毒药。'
        break
      }
      const target = choice.value ? requireSeat('选择使用毒药后，还需选择 1 个存活目标。') : null
      if (!choice.value || target) game.confirmWitchPoison(choice.value, target)
      break
    }
    case 'hunter-check':
      game.confirmHunterCheck()
      break
    case 'night-resolve':
      game.resolveDemoNight()
      break
    case 'dawn':
      game.confirmDawn()
      break
    case 'day-exile': {
      const seat = requireSeat('还缺最终放逐玩家。请选择一个仍存活的座位。')
      if (seat) game.confirmExile(seat)
      break
    }
    case 'day-result':
    case 'next-night':
      game.finishDemo()
      await router.push('/summary')
      break
  }
}

const skip = () => {
  if (game.demoStep === 'witch-antidote') {
    choice.value = false
    game.confirmWitchSave(false)
  } else if (game.demoStep === 'witch-poison') {
    choice.value = false
    game.confirmWitchPoison(false, null)
  }
}

const canContinue = computed(() => {
  if (isRegisteringIdentity.value && registrationRole.value)
    return selected.value.length === registrationRoleCount.value
  if (['wolves', 'seer', 'day-exile'].includes(game.demoStep)) return selected.value.length === 1
  if (['seer-result', 'witch-info'].includes(game.demoStep)) return viewedPrivateInfo.value
  if (game.demoStep === 'witch-antidote') return choice.value !== null
  if (game.demoStep === 'witch-poison')
    return choice.value === false || (choice.value === true && selected.value.length === 1)
  return true
})

const continueLabel = computed(() => {
  if (isRegisteringIdentity.value) return '确认身份，继续行动'
  if (game.demoStep === 'day-result' || game.demoStep === 'next-night') return '结束演示'
  if (game.demoStep === 'night-resolve') return '生成天亮结果'
  return '确认并继续'
})
</script>

<template>
  <div class="game-page" :class="{ 'game-page--night': game.isNight }">
    <div class="game-topline">
      <span class="demo-badge">
        演示流程 ·
        {{
          game.identityConfirmed
            ? '身份已同步'
            : `身份 ${game.assignedSeats.length}/${game.config.playerCount}`
        }}
      </span>
      <SaveStatus />
    </div>
    <AppProgress
      :value="game.currentStepNumber"
      :max="game.totalGameSteps"
      :label="game.isNight ? `第 ${game.round} 夜` : `第 ${game.round} 天`"
      compact
    />

    <PromptPanel
      :eyebrow="step.eyebrow"
      :title="step.title"
      :prompt="promptText"
      :instruction="instructionText"
      :tone="step.phase"
      @repeat="repeatPrompt"
    />

    <Transition name="feedback">
      <p v-if="notice" class="success-feedback" role="status">✓ {{ notice }}</p>
    </Transition>

    <section
      v-if="
        isRegisteringIdentity ||
        game.demoStep === 'wolves' ||
        game.demoStep === 'seer' ||
        game.demoStep === 'day-exile'
      "
      class="game-control"
      :aria-label="isRegisteringIdentity ? '登记当前角色身份' : '选择目标'"
    >
      <div class="control-heading">
        <strong>
          {{ isRegisteringIdentity ? `登记${registrationRole?.name}身份` : '选择行动目标' }}
        </strong>
        <span v-if="isRegisteringIdentity">
          已选 {{ selected.length }} / {{ registrationRoleCount }} 人
        </span>
        <span v-else>{{ selected.length ? `已选 ${selected[0]} 号` : '需要选择 1 人' }}</span>
      </div>
      <SeatGrid
        v-model="selected"
        :seats="isRegisteringIdentity ? identitySeats : seats"
        :max="isRegisteringIdentity ? registrationRoleCount : 1"
        :label="
          isRegisteringIdentity
            ? `登记${registrationRole?.name}身份`
            : game.demoStep === 'day-exile'
              ? '选择最终放逐玩家'
              : '选择夜间目标'
        "
        layout="round-table"
        :center-label="tableCenterLabel"
        described-by="game-error"
      />
    </section>

    <IdentityReveal
      v-else-if="game.demoStep === 'seer-result'"
      label="查验结果"
      masked-title="查验结果已遮罩"
      @reveal-change="
        (value) => {
          if (value) viewedPrivateInfo = true
        }
      "
    >
      <div class="private-result" data-sensitive="seer-result">
        <span>{{ game.selections.seerTarget }} 号玩家</span>
        <strong>{{ game.seerResult }}</strong>
        <small>请用手势向预言家示意</small>
      </div>
    </IdentityReveal>

    <IdentityReveal
      v-else-if="game.demoStep === 'witch-info'"
      label="狼刀目标"
      masked-title="狼刀信息已遮罩"
      @reveal-change="
        (value) => {
          if (value) viewedPrivateInfo = true
        }
      "
    >
      <div class="private-result" data-sensitive="wolf-target">
        <span>模拟狼刀目标</span>
        <strong>{{ game.selections.wolfTarget }} 号玩家</strong>
        <small>这只是演示脚本记录</small>
      </div>
    </IdentityReveal>

    <section
      v-else-if="game.demoStep === 'witch-antidote'"
      class="choice-panel"
      aria-label="解药选择"
    >
      <button type="button" :class="{ active: choice === true }" @click="choice = true">
        <span class="choice-mark">+</span
        ><span><strong>使用解药</strong><small>模拟救下狼刀目标</small></span>
      </button>
      <button type="button" :class="{ active: choice === false }" @click="choice = false">
        <span class="choice-mark">×</span
        ><span><strong>不使用</strong><small>保留解药，继续流程</small></span>
      </button>
    </section>

    <section
      v-else-if="game.demoStep === 'witch-poison'"
      class="choice-stack"
      aria-label="毒药选择"
    >
      <div class="choice-panel">
        <button type="button" :class="{ active: choice === true }" @click="choice = true">
          <span class="choice-mark">!</span
          ><span><strong>使用毒药</strong><small>还需选择一名目标</small></span>
        </button>
        <button
          type="button"
          :class="{ active: choice === false }"
          @click="((choice = false), (selected = []))"
        >
          <span class="choice-mark">×</span
          ><span><strong>不使用</strong><small>保留毒药，继续流程</small></span>
        </button>
      </div>
      <SeatGrid
        v-if="choice === true"
        v-model="selected"
        :seats="seats"
        :max="1"
        label="选择模拟毒药目标"
        layout="round-table"
        center-label="毒药目标"
        described-by="game-error"
      />
    </section>

    <section v-else-if="game.demoStep === 'hunter-check'" class="resolution-card hunter-check-card">
      <span class="resolution-icon" aria-hidden="true">H</span>
      <div>
        <strong>猎人身份已同步</strong>
        <p>已登记 {{ game.assignedSeatsByRole('hunter')[0] }} 号。请确认猎人已收到技能手势。</p>
      </div>
    </section>

    <section v-else-if="game.demoStep === 'night-resolve'" class="resolution-card">
      <span class="resolution-icon" aria-hidden="true">✓</span>
      <div>
        <strong>夜间信息已收齐</strong>
        <p>狼刀、查验与用药选择已记录。点击下方按钮生成模拟天亮结果。</p>
      </div>
    </section>

    <section v-else-if="game.demoStep === 'dawn'" class="dawn-result" aria-live="polite">
      <svg viewBox="0 0 90 90" aria-hidden="true">
        <circle cx="45" cy="45" r="19" />
        <path d="M45 5v13M45 72v13M5 45h13M72 45h13M17 17l9 9M64 64l9 9M73 17l-9 9M26 64l-9 9" />
      </svg>
      <span>请向全场宣布</span>
      <strong>{{ dawnText }}</strong>
      <small>不公开身份与死亡原因</small>
    </section>

    <section
      v-else-if="game.demoStep === 'day-result'"
      class="resolution-card resolution-card--day"
    >
      <span class="resolution-icon" aria-hidden="true">{{ game.selections.exileTarget }}</span>
      <div>
        <strong>{{ game.selections.exileTarget }} 号已记录为放逐玩家</strong>
        <p>状态已经更新。现在选择继续预览或结束演示。</p>
      </div>
    </section>

    <section v-else-if="game.demoStep === 'next-night'" class="next-night-preview">
      <div class="night-window" aria-hidden="true"><span /></div>
      <strong>昼夜衔接完成</strong>
      <p>下一阶段计算、技能资源和正式胜负判断将在 Phase 2–3 接入。</p>
    </section>

    <p v-if="error" id="game-error" class="form-error" role="alert">{{ error }}</p>

    <div class="sticky-actions sticky-actions--game">
      <AppButton
        variant="quiet"
        :disabled="game.demoStep === 'night-intro'"
        @click="game.previousGameStep()"
        >上一步</AppButton
      >
      <AppButton v-if="step.canSkip" variant="secondary" @click="skip">跳过</AppButton>
      <AppButton
        v-if="game.demoStep === 'day-result'"
        variant="secondary"
        @click="game.previewNextNight()"
        >预览下一夜</AppButton
      >
      <AppButton data-testid="continue-game" :disabled="!canContinue" @click="continueStep">
        {{ continueLabel }}
      </AppButton>
    </div>
  </div>
</template>
