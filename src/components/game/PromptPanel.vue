<script setup lang="ts">
defineProps<{
  eyebrow: string
  title: string
  prompt: string
  instruction: string
  tone?: 'night' | 'day'
}>()

const emit = defineEmits<{ repeat: [] }>()
</script>

<template>
  <section class="prompt-panel" :class="`prompt-panel--${tone ?? 'day'}`">
    <span class="prompt-eyebrow">{{ eyebrow }}</span>
    <h1>{{ title }}</h1>
    <p class="prompt-script">“{{ prompt }}”</p>
    <div class="prompt-help">
      <span class="prompt-help-mark" aria-hidden="true">i</span>
      <p>{{ instruction }}</p>
    </div>
    <button type="button" class="repeat-button" @click="emit('repeat')">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 12a8 8 0 1 0 2.3-5.7L4 8.6M4 4v4.6h4.6" />
      </svg>
      重复提示
    </button>
  </section>
</template>
