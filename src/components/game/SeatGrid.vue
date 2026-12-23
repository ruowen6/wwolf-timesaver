<script setup lang="ts">
import type { SeatView } from '@/domain/game'

const props = withDefaults(
  defineProps<{
    seats: SeatView[]
    modelValue: number[]
    max?: number
    label: string
    describedBy?: string
    layout?: 'grid' | 'round-table'
    centerLabel?: string
  }>(),
  { max: 1, layout: 'grid', centerLabel: '圆桌座位' },
)

const emit = defineEmits<{ 'update:modelValue': [value: number[]] }>()

const isSelected = (seat: number) => props.modelValue.includes(seat)
const seatCaption = (seat: SeatView) => {
  if (seat.statusLabel) return seat.statusLabel
  if (seat.assignedLabel) return seat.dead ? `${seat.assignedLabel} · 离场` : seat.assignedLabel
  if (seat.dead) return '已离场'
  if (isSelected(seat.number)) return '已选择'
  if (seat.unavailableReason) return '已登记'
  return props.layout === 'round-table' ? '待登记' : '可选择'
}

const seatAriaLabel = (seat: SeatView) => {
  const parts = [`${seat.number} 号座位`]
  if (seat.assignedLabel) parts.push(`身份为${seat.assignedLabel}`)
  if (seat.statusLabel) parts.push(seat.statusLabel)
  if (seat.dead) parts.push('已离场')
  else if (seat.unavailableReason) parts.push(seat.unavailableReason)
  if (isSelected(seat.number)) parts.push('已选择')
  return parts.join('，')
}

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
    <div
      class="seat-grid"
      :class="[
        { 'seat-grid--round': layout === 'round-table' },
        layout === 'round-table' ? `seat-grid--count-${seats.length}` : '',
      ]"
      data-testid="seat-grid"
    >
      <div v-if="layout === 'round-table'" class="round-table-center" aria-hidden="true">
        <svg viewBox="0 0 48 48">
          <path d="M29 7a16 16 0 1 0 12 25A18 18 0 0 1 29 7Z" />
          <path d="M13 36h22l3 6H10l3-6Z" />
        </svg>
        <strong>{{ centerLabel }}</strong>
        <small>{{ modelValue.length ? `已选 ${modelValue.length} 人` : '请选择座位' }}</small>
      </div>
      <button
        v-for="(seat, index) in seats"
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
        :aria-label="seatAriaLabel(seat)"
        :title="seat.unavailableReason"
        :data-seat="seat.number"
        :style="
          layout === 'round-table'
            ? {
                '--seat-angle': `${index * (360 / seats.length)}deg`,
                '--seat-counter-angle': `${-index * (360 / seats.length)}deg`,
              }
            : undefined
        "
        @click="toggleSeat(seat)"
      >
        <span class="seat-number">{{ seat.number }}</span>
        <span class="seat-caption">{{ seatCaption(seat) }}</span>
        <span v-if="isSelected(seat.number)" class="seat-check" aria-hidden="true">✓</span>
      </button>
    </div>
  </fieldset>
</template>
