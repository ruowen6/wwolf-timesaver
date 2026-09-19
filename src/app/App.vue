<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import GameModeSelector from '@/components/home/GameModeSelector.vue'
import { useDualGameStore } from '@/stores/dualGame'
import { useGameStore } from '@/stores/game'

const route = useRoute()
const game = useGameStore()
const dualGame = useDualGameStore()
const isNight = computed(
  () => (route.name === 'game' && game.isNight) || (route.name === 'dual-game' && dualGame.isNight),
)
const isHome = computed(() => route.name === 'home')
</script>

<template>
  <div class="app-shell" :class="{ 'theme-night': isNight }">
    <header class="app-header" aria-label="应用栏">
      <RouterLink class="mini-brand" to="/" aria-label="夜灯首页">
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M25 6a13 13 0 1 0 9 21A15 15 0 0 1 25 6Z" />
          <path d="M12 30h16l2 5H10l2-5Z" />
        </svg>
        <span>夜灯</span>
      </RouterLink>
      <GameModeSelector v-if="isHome" />
      <span v-else-if="route.meta.kicker" class="header-kicker">{{ route.meta.kicker }}</span>
    </header>

    <main id="main-content" class="page-frame">
      <RouterView v-slot="{ Component }">
        <Transition name="page" mode="out-in">
          <component :is="Component" :key="route.path" />
        </Transition>
      </RouterView>
    </main>
  </div>
</template>
