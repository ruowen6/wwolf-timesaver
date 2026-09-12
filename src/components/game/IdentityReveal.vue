<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

withDefaults(
  defineProps<{
    label: string
    maskedTitle?: string
    maskedDescription?: string
  }>(),
  {
    maskedTitle: '身份信息已遮罩',
    maskedDescription: '确认四周安全后再查看。',
  },
)

const emit = defineEmits<{ 'reveal-change': [revealed: boolean] }>()
const revealed = ref(false)
let suppressClick = false
let holdTimer: number | null = null
let holding = false

const setRevealed = (value: boolean) => {
  revealed.value = value
  emit('reveal-change', value)
}

const toggle = () => {
  if (suppressClick) {
    suppressClick = false
    return
  }
  setRevealed(!revealed.value)
}

const pressStart = () => {
  holdTimer = window.setTimeout(() => {
    holding = true
    setRevealed(true)
  }, 320)
}

const pressEnd = () => {
  if (holdTimer !== null) window.clearTimeout(holdTimer)
  holdTimer = null
  if (holding) {
    suppressClick = true
    setRevealed(false)
  }
  holding = false
}

const conceal = () => setRevealed(false)
const onVisibility = () => {
  if (document.visibilityState !== 'visible') conceal()
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('blur', conceal)
})

onUnmounted(() => {
  if (holdTimer !== null) window.clearTimeout(holdTimer)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('blur', conceal)
})
</script>

<template>
  <section class="identity-reveal" :class="{ 'identity-reveal--open': revealed }">
    <div v-if="revealed" class="reveal-content" aria-live="polite">
      <div class="reveal-topline">
        <span>{{ label }}</span>
        <button type="button" @click="setRevealed(false)">立即遮罩</button>
      </div>
      <slot />
    </div>
    <div v-else class="reveal-mask">
      <div class="mask-icon" aria-hidden="true">
        <svg viewBox="0 0 56 56">
          <path d="M10 27c8-12 28-12 36 0-8 12-28 12-36 0Z" />
          <path d="m9 9 38 38" />
        </svg>
      </div>
      <strong>{{ maskedTitle }}</strong>
      <p>{{ maskedDescription }}</p>
    </div>
    <button
      v-if="!revealed"
      type="button"
      class="reveal-trigger"
      :aria-label="`查看${label}`"
      @click="toggle"
      @pointerdown="pressStart"
      @pointerup="pressEnd"
      @pointercancel="pressEnd"
      @pointerleave="pressEnd"
    >
      <span aria-hidden="true">◉</span>
      点击查看，或按住临时显示
    </button>
  </section>
</template>
