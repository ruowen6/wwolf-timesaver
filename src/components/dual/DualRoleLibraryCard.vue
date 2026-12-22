<script setup lang="ts">
import { computed } from 'vue'
import { roleArtworkById } from '@/mocks/roleArtwork'
import type { LocalizedDualCardDefinition } from '@/presentation/dualCards'

const props = defineProps<{
  role: LocalizedDualCardDefinition
  count: number
  max: number
}>()

const emit = defineEmits<{
  increment: []
  decrement: []
  remove: []
  'set-count': [value: number]
}>()

const tone = computed(() => {
  if (props.role.category === 'wolf') return 'wolf'
  return props.role.category === 'civilian' ? 'villager' : 'god'
})
</script>

<template>
  <article
    class="library-role-card"
    :class="[`library-role-card--${tone}`, { 'library-role-card--active': count > 0 }]"
  >
    <button
      v-if="count > 0"
      type="button"
      class="role-remove"
      :aria-label="`移除全部${role.name}`"
      @click="emit('remove')"
    >
      <span aria-hidden="true">×</span>
    </button>
    <button
      type="button"
      class="role-add-button"
      :disabled="count >= max"
      :aria-label="count >= max ? `${role.name}已达数量上限` : `添加一张${role.name}`"
      @click="emit('increment')"
    >
      <span class="role-art" aria-hidden="true">
        <img :src="roleArtworkById[role.id]" alt="" />
      </span>
      <strong>{{ role.name }}</strong>
      <small>{{ count ? `已加入 ${count} 张` : '点击卡牌添加' }}</small>
    </button>
    <div class="role-quantity" role="group" :aria-label="`${role.name}数量`">
      <button
        type="button"
        :disabled="count === 0"
        :aria-label="`减少一张${role.name}`"
        @click="emit('decrement')"
      >
        −
      </button>
      <label>
        <span class="sr-only">{{ role.name }}数量</span>
        <input
          type="number"
          inputmode="numeric"
          min="0"
          :max="max"
          :value="count"
          :aria-label="`${role.name}数量`"
          @change="emit('set-count', Number(($event.target as HTMLInputElement).value))"
        />
      </label>
      <button
        type="button"
        :disabled="count >= max"
        :aria-label="`增加一张${role.name}`"
        @click="emit('increment')"
      >
        +
      </button>
    </div>
  </article>
</template>
