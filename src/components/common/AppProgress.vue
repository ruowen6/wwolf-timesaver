<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{ value: number; max: number; label: string; compact?: boolean }>(),
  { compact: false },
)

const percent = computed(() => Math.min(100, Math.max(0, (props.value / props.max) * 100)))
</script>

<template>
  <div class="progress-wrap" :class="{ 'progress-wrap--compact': compact }">
    <div class="progress-meta">
      <span>{{ label }}</span>
      <strong>{{ value }} / {{ max }}</strong>
    </div>
    <div
      class="progress-track"
      role="progressbar"
      :aria-label="label"
      :aria-valuenow="value"
      aria-valuemin="0"
      :aria-valuemax="max"
    >
      <span class="progress-fill" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>
