<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import DualVoteTally from '@/components/dual/DualVoteTally.vue'
import SeatGrid from '@/components/game/SeatGrid.vue'
import type { DualBallot } from '@/domain/dualVoting'
import type { SeatView } from '@/domain/game'
import { useDualGameStore } from '@/stores/dualGame'

const props = defineProps<{ modelValue: DualBallot[]; describedBy?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: DualBallot[]] }>()

const game = useDualGameStore()
const openVoter = ref<number | null>(null)
const menu = ref<HTMLElement | null>(null)

const ballotOf = (seat: number) => props.modelValue.find((ballot) => ballot.voterSeat === seat)
const missingSeats = computed(() => game.dayVoteVoterSeats.filter((seat) => !ballotOf(seat)))
const tally = computed(() => game.tallyBallots(props.modelValue))

const seatViews = computed<SeatView[]>(() =>
  game.seats.map((number) => {
    if (!game.activeIdentityBySeat(number)) return { number, dead: true }
    if (number === 1) return { number, statusLabel: '不投票', unavailableReason: '上帝不投票' }
    if (!game.dayVoteVoterSeats.includes(number)) {
      return game.seatCanVote(number)
        ? { number, statusLabel: 'PK 台', unavailableReason: 'PK 台上的玩家不能投票' }
        : { number, statusLabel: '无投票权', unavailableReason: '白痴翻牌后已失去投票权' }
    }
    const ballot = ballotOf(number)
    if (!ballot) return { number, statusLabel: '未投' }
    return {
      number,
      statusLabel: ballot.targetSeat === null ? '弃票' : `投 ${ballot.targetSeat}号`,
    }
  }),
)

/** Moves on to the next seat without a ballot, so a round of votes is one tap per player. */
const nextMissingSeat = (after: number, recorded: DualBallot[]) => {
  const open = game.dayVoteVoterSeats.filter(
    (seat) => !recorded.some((ballot) => ballot.voterSeat === seat),
  )
  return open.find((seat) => seat > after) ?? open[0] ?? null
}

const castBallot = (targetSeat: number | null) => {
  const voterSeat = openVoter.value
  if (voterSeat === null) return
  const wasMissing = !ballotOf(voterSeat)
  const next = [
    ...props.modelValue.filter((ballot) => ballot.voterSeat !== voterSeat),
    { voterSeat, targetSeat },
  ]
  emit('update:modelValue', next)
  openVoter.value = wasMissing ? nextMissingSeat(voterSeat, next) : null
}

const abstainMissing = () =>
  emit('update:modelValue', [
    ...props.modelValue,
    ...missingSeats.value.map((voterSeat) => ({ voterSeat, targetSeat: null })),
  ])

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') openVoter.value = null
}

watch(openVoter, async (seat) => {
  if (seat === null) return
  await nextTick()
  menu.value?.focus()
})
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="ballot-board">
    <div class="control-heading">
      <strong>点击玩家，记录她投给谁</strong>
      <span data-testid="dual-ballot-progress">
        已记录 {{ game.dayVoteVoterSeats.length - missingSeats.length }} /
        {{ game.dayVoteVoterSeats.length }} 人
      </span>
    </div>
    <SeatGrid
      :model-value="openVoter === null ? [] : [openVoter]"
      :seats="seatViews"
      label="选择投票的玩家"
      layout="round-table"
      center-label="放逐投票"
      :described-by="describedBy"
      @update:model-value="openVoter = $event[0] ?? null"
    />
    <AppButton
      v-if="missingSeats.length"
      variant="secondary"
      block
      data-testid="dual-abstain-rest"
      @click="abstainMissing"
      >其余 {{ missingSeats.length }} 人都算弃票</AppButton
    >
    <DualVoteTally :record="tally" title="当前票数" />

    <Teleport to="body">
      <div v-if="openVoter !== null" class="ballot-backdrop" @mousedown.self="openVoter = null">
        <section
          ref="menu"
          class="ballot-menu"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-label="`${openVoter} 号投给谁`"
          data-testid="dual-ballot-menu"
        >
          <strong>{{ openVoter }} 号投给谁？</strong>
          <div class="ballot-options">
            <button
              v-for="seat in game.dayVoteCandidateSeats"
              :key="seat"
              type="button"
              :class="{ active: ballotOf(openVoter)?.targetSeat === seat }"
              :data-ballot-target="seat"
              @click="castBallot(seat)"
            >
              {{ seat }} 号
            </button>
            <button
              type="button"
              class="ballot-abstain"
              :class="{ active: ballotOf(openVoter)?.targetSeat === null }"
              data-ballot-target="abstain"
              @click="castBallot(null)"
            >
              弃票
            </button>
          </div>
          <AppButton variant="quiet" block @click="openVoter = null">关闭</AppButton>
        </section>
      </div>
    </Teleport>
  </div>
</template>
