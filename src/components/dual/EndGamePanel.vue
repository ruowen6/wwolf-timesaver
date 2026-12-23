<script setup lang="ts">
import { computed } from 'vue'
import type { DualWinner } from '@/domain/dualGame'
import { localeMessages, renderGameResultReason, renderWinner } from '@/i18n'
import { useDualGameStore } from '@/stores/dualGame'

const game = useDualGameStore()
const ui = localeMessages['zh-CN'].ui
const outcomes: DualWinner[] = ['wolf', 'good', 'third-party', 'draw']
const ruling = computed(() => game.decisiveVictory)
</script>

<template>
  <section class="end-game-panel" :aria-label="ui.endGameTitle">
    <div class="end-game-heading">
      <strong>{{ ui.endGameTitle }}</strong>
      <small v-if="ruling">
        {{ ui.endGameRuling }}：{{ renderWinner(ruling.winner, 'zh-CN') }}。{{
          renderGameResultReason(ruling.reason, 'zh-CN')
        }}
      </small>
      <small>{{ ui.endGameHint }}</small>
    </div>
    <div class="end-game-options">
      <button
        v-for="winner in outcomes"
        :key="winner"
        type="button"
        class="end-game-option"
        :class="[`end-game-option--${winner}`, { recommended: ruling?.winner === winner }]"
        :disabled="Boolean(game.result)"
        :data-testid="`dual-end-${winner}`"
        @click="game.endGame(winner)"
      >
        <strong>{{ renderWinner(winner, 'zh-CN') }}</strong>
        <small v-if="ruling?.winner === winner">{{ ui.endGameRuling }}</small>
      </button>
    </div>
  </section>
</template>
