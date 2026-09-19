<script setup lang="ts">
import type { GameMode } from '@/domain/game'
import { useGameStore } from '@/stores/game'

const game = useGameStore()

const modes: Array<{ id: GameMode; label: string }> = [
  { id: 'single', label: '单身份' },
  { id: 'dual', label: '双身份' },
]
</script>

<template>
  <div class="game-mode-selector" role="radiogroup" aria-label="游戏身份模式">
    <button
      v-for="mode in modes"
      :key="mode.id"
      type="button"
      role="radio"
      :data-game-mode="mode.id"
      :aria-checked="game.mode === mode.id"
      :class="{ active: game.mode === mode.id }"
      @click="game.setGameMode(mode.id)"
    >
      {{ mode.label }}
    </button>
  </div>
</template>
