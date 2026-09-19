<script setup lang="ts">
import { computed } from 'vue'
import type { RoleDefinition } from '@/domain/game'
import { roleArtworkById } from '@/mocks/roleArtwork'

const props = defineProps<{
  role: RoleDefinition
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
  if (props.role.camp === 'wolf') return 'wolf'
  return props.role.id === 'villager' ? 'villager' : 'god'
})

const updateCount = (event: Event) => {
  const input = event.target as HTMLInputElement
  emit('set-count', Number(input.value))
}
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
      :title="`移除${role.name}`"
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
          @change="updateCount"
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
