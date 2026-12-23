<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { explosionsThatSwallowBadge } from '@/domain/dualSheriffElection'
import { useDualGameStore } from '@/stores/dualGame'

/** Shown during speeches only: records which wolf self-explodes and the target she suggests. */
const game = useDualGameStore()
const open = ref(false)
const explodingSeat = ref<number | null>(null)
/** `null` means she suggests nobody; `undefined` means the moderator has not recorded it yet. */
const hintSeat = ref<number | null | undefined>()
const menu = ref<HTMLElement | null>(null)

const hintSeats = computed(() =>
  explodingSeat.value === null ? [] : game.knifeHintSeatsFor(explodingSeat.value),
)
const consequence = computed(() => {
  if (game.step !== 'sheriff-election') {
    return explodingSeat.value !== null && explodingSeat.value === game.sheriffSeat
      ? '她是警长：先移交或撕毁警徽，再进入黑夜。'
      : '今天不再投票，立即进入黑夜。'
  }
  return game.sheriffElection.explodedSeats.length + 1 >= explosionsThatSwallowBadge
    ? '这是竞选中的第二次自爆：警徽被吞，本局没有警长，立即进入黑夜。'
    : '竞选中断，立即进入黑夜；明天接着竞选。先不要公布昨夜信息。'
})

const show = () => {
  // With one wolf on the table there is nothing to choose.
  chooseWolf(game.selfExplodeSeats.length === 1 ? game.selfExplodeSeats[0]! : null)
  open.value = true
}
const chooseWolf = (seat: number | null) => {
  explodingSeat.value = seat
  hintSeat.value = undefined
}
const confirm = () => {
  if (explodingSeat.value === null || hintSeat.value === undefined) return
  open.value = !game.selfExplode(explodingSeat.value, hintSeat.value)
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') open.value = false
}
watch(open, async (isOpen) => {
  if (!isOpen) return
  await nextTick()
  menu.value?.focus()
})
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <section class="self-explode" aria-label="狼人自爆">
    <AppButton
      variant="secondary"
      block
      :disabled="!game.selfExplodeSeats.length"
      data-testid="dual-self-explode"
      @click="show"
      >有狼人自爆</AppButton
    >
    <small v-if="!game.selfExplodeSeats.length"
      >现在没有能自爆的生效牌，只有普通狼人可以自爆。</small
    >

    <Teleport to="body">
      <div v-if="open" class="ballot-backdrop" @mousedown.self="open = false">
        <section
          ref="menu"
          class="ballot-menu"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          aria-label="记录狼人自爆"
          data-testid="dual-self-explode-menu"
        >
          <strong>谁自爆？</strong>
          <div class="ballot-options">
            <button
              v-for="seat in game.selfExplodeSeats"
              :key="seat"
              type="button"
              :class="{ active: explodingSeat === seat }"
              :aria-pressed="explodingSeat === seat"
              :data-explode-seat="seat"
              @click="chooseWolf(seat)"
            >
              {{ seat }} 号
            </button>
          </div>

          <template v-if="explodingSeat !== null">
            <strong>指刀几号？</strong>
            <div class="ballot-options">
              <button
                v-for="seat in hintSeats"
                :key="seat"
                type="button"
                :class="{ active: hintSeat === seat }"
                :aria-pressed="hintSeat === seat"
                :data-knife-hint="seat"
                @click="hintSeat = seat"
              >
                {{ seat }} 号<small v-if="seat === explodingSeat">她的下牌</small>
              </button>
              <button
                type="button"
                class="ballot-abstain"
                :class="{ active: hintSeat === null }"
                :aria-pressed="hintSeat === null"
                data-knife-hint="none"
                @click="hintSeat = null"
              >
                不指刀
              </button>
            </div>
            <p class="self-explode-note">{{ consequence }}</p>
          </template>

          <AppButton
            variant="danger"
            block
            :disabled="explodingSeat === null || hintSeat === undefined"
            data-testid="dual-self-explode-confirm"
            @click="confirm"
            >{{
              explodingSeat === null ? '先选自爆的玩家' : `确认 ${explodingSeat} 号自爆`
            }}</AppButton
          >
          <AppButton variant="quiet" block @click="open = false">取消</AppButton>
        </section>
      </div>
    </Teleport>
  </section>
</template>
