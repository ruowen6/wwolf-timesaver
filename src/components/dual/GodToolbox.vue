<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { dualRoleOrder } from '@/domain/dualCards'
import type { DualPlayerIdentitySlot, DualRoleId } from '@/domain/dualGame'
import { dualRoleById } from '@/presentation/dualCards'
import { useDualGameStore } from '@/stores/dualGame'

const game = useDualGameStore()
const adminSeat = ref(1)
const adminSlot = ref<DualPlayerIdentitySlot>('upper')
const adminRole = ref<DualRoleId>('villager')
const adminAlive = ref(true)
const adminNotice = ref('')
const customMinutes = ref(2)
const customSeconds = ref(0)
const timerState = ref<'running' | 'paused' | 'finished' | null>(null)
const remainingSeconds = ref(0)
const timerDurationSeconds = ref(0)
const flashing = ref(false)
let intervalId: ReturnType<typeof window.setInterval> | null = null
let flashTimeoutId: ReturnType<typeof window.setTimeout> | null = null

const formattedTime = computed(() => {
  const minutes = Math.floor(remainingSeconds.value / 60)
  const seconds = remainingSeconds.value % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})

const clearClock = () => {
  if (intervalId !== null) window.clearInterval(intervalId)
  intervalId = null
}

const triggerFlash = () => {
  flashing.value = false
  window.requestAnimationFrame(() => {
    flashing.value = true
    if (flashTimeoutId !== null) window.clearTimeout(flashTimeoutId)
    flashTimeoutId = window.setTimeout(() => {
      flashing.value = false
      flashTimeoutId = null
    }, 420)
  })
}

const beginClock = () => {
  clearClock()
  timerState.value = 'running'
  intervalId = window.setInterval(() => {
    remainingSeconds.value = Math.max(0, remainingSeconds.value - 1)
    if (remainingSeconds.value === 30 || (remainingSeconds.value <= 5 && remainingSeconds.value > 0)) {
      triggerFlash()
    }
    if (remainingSeconds.value === 0) {
      clearClock()
      timerState.value = 'finished'
      triggerFlash()
    }
  }, 1000)
}

const startTimer = (seconds: number) => {
  const duration = Math.max(1, Math.min(59 * 60 + 59, Math.round(seconds)))
  timerDurationSeconds.value = duration
  remainingSeconds.value = duration
  if (duration === 30 || duration <= 5) triggerFlash()
  beginClock()
}

const startCustomTimer = () => {
  const minutes = Number.isFinite(customMinutes.value) ? Math.max(0, customMinutes.value) : 0
  const seconds = Number.isFinite(customSeconds.value) ? Math.max(0, customSeconds.value) : 0
  startTimer(Math.floor(minutes) * 60 + Math.floor(seconds))
}

const togglePause = () => {
  if (timerState.value === 'running') {
    clearClock()
    timerState.value = 'paused'
  } else if (timerState.value === 'paused') beginClock()
}

const restartTimer = () => startTimer(timerDurationSeconds.value)

const closeTimer = () => {
  clearClock()
  timerState.value = null
  remainingSeconds.value = 0
  flashing.value = false
}

const applyAdminChange = () => {
  if (!game.adminUpdateIdentity(adminSeat.value, adminSlot.value, adminRole.value, adminAlive.value)) {
    adminNotice.value = '修正失败，请检查座位。'
    return
  }
  adminNotice.value = '修正已写入复盘。'
}

onBeforeUnmount(() => {
  clearClock()
  if (flashTimeoutId !== null) window.clearTimeout(flashTimeoutId)
})
</script>

<template>
  <details class="god-toolbox" data-testid="god-toolbox">
    <summary aria-label="展开上帝工具箱">
      <span aria-hidden="true">⚙</span>
      <strong>上帝工具箱</strong>
    </summary>

    <div class="god-toolbox-menu">
      <section aria-labelledby="god-timer-title">
        <div class="god-toolbox-heading">
          <strong id="god-timer-title">倒计时</strong>
          <small>全屏展示，30 秒及最后 5 秒闪烁提醒</small>
        </div>
        <div class="god-timer-presets">
          <AppButton variant="secondary" data-testid="timer-60" @click="startTimer(60)">1 分钟</AppButton>
          <AppButton variant="secondary" data-testid="timer-90" @click="startTimer(90)">1 分 30 秒</AppButton>
        </div>
        <div class="god-custom-timer">
          <label>分钟<input v-model.number="customMinutes" type="number" min="0" max="59" /></label>
          <label>秒<input v-model.number="customSeconds" type="number" min="0" max="59" /></label>
          <AppButton @click="startCustomTimer">开始自定义计时</AppButton>
        </div>
      </section>

      <details class="god-admin-tool">
        <summary><strong>Super Admin 修正</strong><small>修改会自动写入复盘</small></summary>
        <div class="dual-admin-fields">
          <label>座位<input v-model.number="adminSeat" type="number" min="1" :max="game.config.participantCount" /></label>
          <label>牌位<select v-model="adminSlot" :disabled="adminSeat === 1">
            <option v-if="adminSeat === 1" value="upper">上帝单牌</option>
            <template v-else>
              <option value="upper">上牌</option>
              <option value="lower">下牌</option>
            </template>
          </select></label>
          <label>身份<select v-model="adminRole">
            <option v-for="roleId in dualRoleOrder" :key="roleId" :value="roleId">{{ dualRoleById[roleId].name }}</option>
          </select></label>
          <label>状态<select v-model="adminAlive">
            <option :value="true">存活</option>
            <option :value="false">死亡</option>
          </select></label>
          <AppButton variant="danger" @click="applyAdminChange">应用并记录</AppButton>
          <small v-if="adminNotice" class="god-admin-notice" role="status">{{ adminNotice }}</small>
        </div>
      </details>
    </div>
  </details>

  <Teleport to="body">
    <div
      v-if="timerState"
      class="god-timer-overlay"
      :class="{
        'god-timer-overlay--flash': flashing,
        'god-timer-overlay--finished': timerState === 'finished',
      }"
      data-testid="god-timer-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="上帝倒计时"
    >
      <div class="god-timer-orbit" aria-hidden="true"></div>
      <div class="god-timer-content">
        <span>{{ timerState === 'finished' ? '时间到' : timerState === 'paused' ? '计时暂停' : '倒计时' }}</span>
        <strong aria-live="polite" data-testid="god-timer-time">{{ formattedTime }}</strong>
        <small v-if="timerState === 'running' && remainingSeconds <= 30">请准备结束发言</small>
        <div class="god-timer-actions">
          <AppButton v-if="timerState !== 'finished'" variant="secondary" @click="togglePause">
            {{ timerState === 'paused' ? '继续' : '暂停' }}
          </AppButton>
          <AppButton v-if="timerState === 'finished'" @click="restartTimer">再来一次</AppButton>
          <AppButton variant="quiet" @click="closeTimer">关闭</AppButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>
