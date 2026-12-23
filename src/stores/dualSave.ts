import { defineStore } from 'pinia'
import { watch } from 'vue'
import type { DualGameResult } from '@/domain/dualGame'
import {
  readDualSave,
  removeDualSave,
  writeDualSave,
  type DualSaveProblem,
  type DualSaveWriteResult,
} from '@/services/dualSaveFile'
import { createDualGameState, useDualGameStore } from '@/stores/dualGame'
import type { DualGameState } from '@/stores/dualGame'
import { useGameStore } from '@/stores/game'

export interface DualSaveSummary {
  savedAt: string
  round: number
  /** Null while the match is still running. */
  winner: DualGameResult['winner'] | null
}

const summarize = (state: DualGameState, savedAt: string): DualSaveSummary => ({
  savedAt,
  round: state.round,
  winner: state.result?.winner ?? null,
})

export const useDualSaveStore = defineStore('dual-save', {
  state: () => ({
    summary: null as DualSaveSummary | null,
    problem: null as DualSaveProblem | null,
    writeStatus: null as DualSaveWriteResult | null,
  }),

  actions: {
    /** Looks up the saved match for the home page without loading it. */
    refresh() {
      const game = useDualGameStore()
      if (game.configConfirmed) {
        this.summary = summarize(game.$state, this.summary?.savedAt ?? new Date().toISOString())
        this.problem = null
        return
      }
      const saved = readDualSave(createDualGameState())
      this.summary = saved.status === 'ok' ? summarize(saved.state, saved.savedAt) : null
      this.problem =
        saved.status === 'damaged' || saved.status === 'incompatible' ? saved.status : null
    },
    save() {
      const game = useDualGameStore()
      if (!game.configConfirmed) return
      const savedAt = new Date().toISOString()
      this.writeStatus = writeDualSave(game.$state, savedAt)
      this.problem = null
      this.summary = summarize(game.$state, savedAt)
    },
    /** Loads the saved match unless one is already open. Returns whether there is one to play. */
    resume() {
      const game = useDualGameStore()
      if (!game.configConfirmed) {
        const saved = readDualSave(createDualGameState())
        if (saved.status !== 'ok') {
          this.refresh()
          return false
        }
        game.restore(saved.state)
      }
      const app = useGameStore()
      app.setGameMode('dual')
      app.created = true
      return true
    },
    remove() {
      removeDualSave()
      useDualGameStore().$reset()
      this.$reset()
    },
  },
})

/**
 * Saves after every change to a running match. Resetting the store keeps the last save.
 * This watches the state directly because `$subscribe` stays silent for the rest of the tick
 * after a `$reset`, which would miss the start of every new match.
 */
export const startDualAutosave = () => {
  const game = useDualGameStore()
  const save = useDualSaveStore()
  return watch(
    () => game.$state,
    () => save.save(),
    { deep: true },
  )
}
