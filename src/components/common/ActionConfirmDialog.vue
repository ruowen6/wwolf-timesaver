<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    description: string
    confirmLabel?: string
    tone?: 'normal' | 'danger'
  }>(),
  { confirmLabel: '确认', tone: 'normal' },
)

const emit = defineEmits<{ confirm: []; cancel: [] }>()
const confirmButton = ref<{ focus: () => void } | null>(null)
const dialogElement = ref<HTMLElement | null>(null)
let returnFocus: HTMLElement | null = null

const focusDialog = async () => {
  if (!props.open) return
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  await nextTick()
  confirmButton.value?.focus()
}

watch(
  () => props.open,
  (open) => {
    if (open) void focusDialog()
    else {
      returnFocus?.focus()
      returnFocus = null
    }
  },
)

const onKeydown = (event: KeyboardEvent) => {
  if (!props.open) return
  if (event.key === 'Escape') emit('cancel')
  if (event.key !== 'Tab') return

  const focusable = dialogElement.value?.querySelectorAll<HTMLElement>(
    'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
  )
  if (!focusable?.length) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  void focusDialog()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  returnFocus?.focus()
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="dialog-backdrop" @mousedown.self="emit('cancel')">
      <section
        ref="dialogElement"
        class="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        aria-describedby="dialog-description"
      >
        <div class="dialog-mark" :class="`dialog-mark--${tone}`" aria-hidden="true">✓</div>
        <h2 id="dialog-title">{{ title }}</h2>
        <p id="dialog-description">{{ description }}</p>
        <div class="dialog-actions">
          <AppButton variant="quiet" @click="emit('cancel')">再检查一下</AppButton>
          <AppButton
            ref="confirmButton"
            :variant="tone === 'danger' ? 'danger' : 'primary'"
            @click="emit('confirm')"
          >
            {{ confirmLabel }}
          </AppButton>
        </div>
      </section>
    </div>
  </Teleport>
</template>
