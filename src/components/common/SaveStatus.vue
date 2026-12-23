<script setup lang="ts">
import { prototypeStorage } from '@/services/prototypeStorage'

withDefaults(defineProps<{ label?: string }>(), { label: () => prototypeStorage.label })
</script>

<template>
  <div class="save-status" role="status">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 3h8l4 4v14H5V3h2Zm2 0v6h6V3M8 21v-7h8v7" />
    </svg>
    <span>{{ label }}</span>
  </div>
</template>
