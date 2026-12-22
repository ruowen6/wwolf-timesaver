<script setup lang="ts">
import { dualRoleById } from '@/presentation/dualCards'
import type { DualIdentitySlot, DualRoleId } from '@/domain/dualGame'
import { dualIdentityKey } from '@/domain/dualGame'
import { useDualGameStore } from '@/stores/dualGame'

const props = withDefaults(
  defineProps<{
    modelValue: string[]
    mode: 'identity' | 'target'
    label: string
    centerLabel: string
    max?: number
    currentRole?: DualRoleId | null
    describedBy?: string
    disabledSeats?: number[]
  }>(),
  { max: 1, currentRole: null, describedBy: undefined, disabledSeats: () => [] },
)

const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()
const game = useDualGameStore()
const playerSlots: DualIdentitySlot[] = ['upper', 'lower']

const isSelected = (key: string) => props.modelValue.includes(key)
const isSeatSelected = (seat: number) =>
  seat === 1
    ? isSelected(dualIdentityKey(1, 'god'))
    : playerSlots.some((slot) => isSelected(dualIdentityKey(seat, slot)))
const assignedRole = (seat: number, slot: DualIdentitySlot) => {
  if (slot === 'god') return seat === 1 ? game.moderatorRole : null
  return game.assignments[seat]?.[slot] ?? null
}
const displayedRole = (seat: number, slot: DualIdentitySlot) => {
  const key = dualIdentityKey(seat, slot)
  if (isSelected(key) && props.mode === 'identity' && props.currentRole) {
    return dualRoleById[props.currentRole].name
  }
  const roleId = assignedRole(seat, slot)
  if (roleId === 'hidden_wolf') {
    const learnedRoleId = game.hiddenWolfLearnedRole(key)
    if (learnedRoleId) {
      return `隐狼（已学习${dualRoleById[learnedRoleId].name}身份）`
    }
  }
  if (roleId) return dualRoleById[roleId].name
  return '未知'
}

const isActive = (seat: number, slot: DualIdentitySlot) =>
  game.activeIdentityBySeat(seat)?.slot === slot
const isPendingDeath = (seat: number, slot: DualIdentitySlot) =>
  game.identityLifecycle(seat, slot) === 'pending-death'
const isSheriffIdentity = (seat: number, slot: DualIdentitySlot) =>
  game.sheriffIdentityKey === dualIdentityKey(seat, slot)
const isPendingIdentity = (seat: number, slot: DualIdentitySlot) =>
  !game.identityConfirmed &&
  ((slot === 'god' && seat === 1 && !game.moderatorRole) ||
    (slot === 'upper' && !assignedRole(seat, 'upper')))
const isEffective = (seat: number, slot: DualIdentitySlot) =>
  isActive(seat, slot) || isPendingIdentity(seat, slot)

const isDisabled = (seat: number, slot: DualIdentitySlot) => {
  if (props.disabledSeats.includes(seat)) return true
  if (props.mode === 'target') return !isEffective(seat, slot)
  const roleId = assignedRole(seat, slot)
  return Boolean(roleId && roleId !== props.currentRole)
}

const ariaLabel = (seat: number, slot: DualIdentitySlot) => {
  const slotLabel = slot === 'god' ? '上帝牌' : slot === 'upper' ? '上牌' : '下牌'
  const pieces = [`${seat}号${slotLabel}`, displayedRole(seat, slot)]
  if (game.isIdentityDead(seat, slot)) pieces.push('已死亡')
  else if (isPendingDeath(seat, slot)) pieces.push('待结算死亡')
  else if (isEffective(seat, slot)) pieces.push('当前生效')
  else if (assignedRole(seat, slot)) pieces.push('尚未启用')
  if (isSheriffIdentity(seat, slot)) pieces.push('当前警长')
  if (isSelected(dualIdentityKey(seat, slot))) pieces.push('已选择')
  return pieces.join('，')
}

const toggle = (seat: number, slot: DualIdentitySlot) => {
  if (isDisabled(seat, slot)) return
  const key = dualIdentityKey(seat, slot)
  if (isSelected(key)) {
    emit(
      'update:modelValue',
      props.modelValue.filter((item) => item !== key),
    )
    return
  }
  if (props.max === 1) {
    emit('update:modelValue', [key])
    return
  }
  if (props.modelValue.length < props.max) {
    emit('update:modelValue', [...props.modelValue, key])
  }
}
</script>

<template>
  <fieldset class="seat-fieldset" :aria-describedby="describedBy">
    <legend class="sr-only">{{ label }}</legend>
    <div
      class="dual-round-table"
      :class="`dual-round-table--count-${game.seats.length}`"
      data-testid="dual-round-table"
    >
      <div class="round-table-center" aria-hidden="true">
        <svg viewBox="0 0 48 48">
          <path d="M29 7a16 16 0 1 0 12 25A18 18 0 0 1 29 7Z" />
          <path d="M13 36h22l3 6H10l3-6Z" />
        </svg>
        <strong>{{ centerLabel }}</strong>
        <small>{{ modelValue.length ? `已选 ${modelValue.length} 张` : '请选择号牌' }}</small>
      </div>

      <div
        v-for="(seat, index) in game.seats"
        :key="seat"
        class="dual-round-seat"
        :class="{
          'dual-round-seat--god': seat === 1,
          'dual-round-seat--selected': isSeatSelected(seat),
          'dual-round-seat--gold-baby': seat !== 1 && game.goldBabySeats.includes(seat),
        }"
        :data-round-seat="seat"
        :style="{
          '--dual-seat-angle': `${index * (360 / game.seats.length)}deg`,
          '--dual-seat-counter-angle': `${-index * (360 / game.seats.length)}deg`,
        }"
      >
        <button
          v-if="seat === 1"
          type="button"
          class="dual-god-seat-button"
          :class="{
            'dual-god-seat-button--selected': isSelected(dualIdentityKey(1, 'god')),
            'dual-god-seat-button--active': isEffective(1, 'god'),
            'dual-god-seat-button--pending': isPendingDeath(1, 'god'),
            'dual-god-seat-button--dead': game.isIdentityDead(1, 'god'),
            'dual-god-seat-button--sheriff': isSheriffIdentity(1, 'god'),
          }"
          :disabled="isDisabled(1, 'god')"
          :aria-pressed="isSelected(dualIdentityKey(1, 'god'))"
          :aria-label="ariaLabel(1, 'god')"
          data-seat="1"
          data-slot="god"
          :data-identity-key="dualIdentityKey(1, 'god')"
          @click="toggle(1, 'god')"
        >
          <span class="dual-god-number">1</span>
          <span class="dual-god-caption">上帝 · {{ displayedRole(1, 'god') }}</span>
          <span
            v-if="isSheriffIdentity(1, 'god')"
            class="dual-sheriff-badge"
            data-testid="dual-sheriff-badge"
            title="当前警长"
            aria-hidden="true"
          >★</span>
          <span
            v-if="isSelected(dualIdentityKey(1, 'god'))"
            class="dual-seat-check"
            aria-hidden="true"
            >✓</span
          >
        </button>

        <template v-else>
          <span class="dual-round-number">{{ seat }}</span>
          <div class="dual-round-halves">
            <button
              v-for="slot in playerSlots"
              :key="slot"
              type="button"
              class="dual-round-half"
              :class="{
                'dual-round-half--selected': isSelected(dualIdentityKey(seat, slot)),
                'dual-round-half--active': isEffective(seat, slot),
                'dual-round-half--pending': isPendingDeath(seat, slot),
                'dual-round-half--dead': game.isIdentityDead(seat, slot),
                'dual-round-half--assigned': assignedRole(seat, slot),
                'dual-round-half--god': slot === 'god',
                'dual-round-half--sheriff': isSheriffIdentity(seat, slot),
              }"
              :disabled="isDisabled(seat, slot)"
              :aria-pressed="isSelected(dualIdentityKey(seat, slot))"
              :aria-label="ariaLabel(seat, slot)"
              :data-seat="seat"
              :data-slot="slot"
              :data-identity-key="dualIdentityKey(seat, slot)"
              @click="toggle(seat, slot)"
            >
              <small>{{ slot === 'upper' ? '上' : '下' }}</small>
              <strong>{{ displayedRole(seat, slot) }}</strong>
              <span
                v-if="isSheriffIdentity(seat, slot)"
                class="dual-sheriff-badge"
                data-testid="dual-sheriff-badge"
                title="当前警长"
                aria-hidden="true"
              >★</span>
              <span
                v-if="isSelected(dualIdentityKey(seat, slot))"
                class="dual-half-check"
                aria-hidden="true"
                >✓</span
              >
            </button>
          </div>
        </template>
      </div>
    </div>
  </fieldset>
</template>
