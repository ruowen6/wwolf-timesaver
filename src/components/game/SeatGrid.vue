<script setup lang="ts">
import type { SeatView } from '@/domain/game'

const props = withDefaults(
  defineProps<{
    seats: SeatView[]
    modelValue: number[]
    max?: number
    label: string
    describedBy?: string
  }>(),
  { max: 1 },
)

const emit = defineEmits<{ 'update:modelValue': [value: number[]] }>()

const isSelected = (seat: number) => props.modelValue.includes(seat)

const toggleSeat = (seat: SeatView) => {
  if (seat.unavailableReason || seat.dead) return
  if (isSelected(seat.number)) {
    emit(
      'update:modelValue',
      props.modelValue.filter((item) => item !== seat.number),
    )
    return
  }
  if (props.max === 1) {
    emit('update:modelValue', [seat.number])
    return
  }
  if (props.modelValue.length < props.max) {
    emit('update:modelValue', [...props.modelValue, seat.number])
  }
}
</script>

<template>
  <fieldset class="seat-fieldset" :aria-describedby="describedBy">
    <legend class="sr-only">{{ label }}</legend>
    <div class="seat-grid" data-testid="seat-grid">
      <button
        v-for="seat in seats"
        :key="seat.number"
        type="button"
        class="seat-button"
        :class="{
          'seat-button--selected': isSelected(seat.number),
          'seat-button--assigned': seat.assignedRole,
          'seat-button--dead': seat.dead,
        }"
        :disabled="Boolean(seat.unavailableReason || seat.dead)"
        :aria-pressed="isSelected(seat.number)"
        :aria-label="`${seat.number} 号座位${seat.dead ? '，已离场' : seat.unavailableReason ? `，${seat.unavailableReason}` : ''}`"
        :title="seat.unavailableReason"
        :data-seat="seat.number"
        @click="toggleSeat(seat)"
      >
        <span class="seat-number">{{ seat.number }}</span>
        <span class="seat-caption">
          <template v-if="seat.dead">已离场</template>
          <template v-else-if="seat.unavailableReason">已登记</template>
          <template v-else-if="isSelected(seat.number)">已选择</template>
          <template v-else>可选择</template>
        </span>
        <span v-if="isSelected(seat.number)" class="seat-check" aria-hidden="true">✓</span>
      </button>
    </div>
  </fieldset>
</template>
