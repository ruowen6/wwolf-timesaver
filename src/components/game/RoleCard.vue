<script setup lang="ts">
import type { RoleDefinition } from '@/domain/game'

defineProps<{ role: RoleDefinition; compact?: boolean }>()
</script>

<template>
  <article
    class="role-card"
    :class="[`role-card--${role.camp}`, { 'role-card--compact': compact }]"
  >
    <span class="role-symbol" aria-hidden="true">{{ role.symbol }}</span>
    <div>
      <div class="role-title-line">
        <h3>{{ role.name }}</h3>
        <span class="role-count">× {{ role.count }}</span>
      </div>
      <p v-if="!compact">{{ role.description }}</p>
      <span class="role-camp">{{ role.camp === 'wolf' ? '狼人阵营' : '好人阵营' }}</span>
    </div>
  </article>
</template>
