<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import type { DualGameEvent, DualIdentitySlot } from '@/domain/dualGame'
import { dualRoleById } from '@/mocks/dualBoard'
import { useDualGameStore } from '@/stores/dualGame'
import { useGameStore } from '@/stores/game'

const router = useRouter()
const game = useDualGameStore()
const appGame = useGameStore()
const result = computed(() => game.result!)

const winnerLabel = computed(() => {
  if (game.result?.winner === 'good') return '好人阵营胜利'
  if (game.result?.winner === 'wolf') return '狼人阵营胜利'
  if (game.result?.winner === 'draw') return '本局平局'
  return '双身份演示完成'
})

const roleName = (seat: number, slot: DualIdentitySlot) => {
  const roleId = slot === 'god' ? game.moderatorRole : game.assignments[seat]?.[slot]
  return roleId ? dualRoleById[roleId].name : '未登记'
}

const slotsFor = (seat: number): DualIdentitySlot[] => (seat === 1 ? ['god'] : ['upper', 'lower'])

const slotState = (seat: number, slot: DualIdentitySlot) => {
  if (game.isIdentityDead(seat, slot)) return '已死亡'
  return game.activeIdentityBySeat(seat)?.slot === slot ? '生效中' : '未启用'
}

const identityLabel = (key: string) => {
  const [seatValue, slotValue] = key.split(':')
  const seat = Number(seatValue)
  const slot: DualIdentitySlot =
    slotValue === 'god' ? 'god' : slotValue === 'lower' ? 'lower' : 'upper'
  const roleId = slot === 'god' ? game.moderatorRole : game.assignments[seat]?.[slot]
  const slotLabel = slot === 'god' ? '上帝牌' : slot === 'upper' ? '上牌' : '下牌'
  return `${seat}号${slotLabel}${roleId ? dualRoleById[roleId].name : '未登记身份'}`
}

const eventActors = (event: DualGameEvent) => {
  return (event.actorIdentityKeys ?? []).map(identityLabel).join('、')
}

const eventTargets = (event: DualGameEvent) =>
  (event.targetIdentityKeys ?? []).map(identityLabel).join('、')

const reviewDetail = (event: DualGameEvent) => {
  const actors = eventActors(event)
  const targets = eventTargets(event)
  if (event.kind === 'wolf-target' && targets) return `${actors || '狼人'}选择击杀${targets}。`
  if (event.kind === 'seer-check' && targets) {
    return `${actors || '预言家'}查验了${targets}，结果为${event.outcome}。`
  }
  if (event.kind === 'witch-save') {
    return event.outcome === '使用解药' && targets
      ? `${actors || '女巫'}对${targets}使用了解药。`
      : `${actors || '女巫'}没有使用解药。`
  }
  if (event.kind === 'witch-poison') {
    return event.outcome === '使用毒药' && targets
      ? `${actors || '女巫'}对${targets}使用了毒药。`
      : `${actors || '女巫'}没有使用毒药。`
  }
  if (event.kind === 'night-resolve' && targets) return `${targets}${event.outcome ?? '死亡'}。`
  if (event.kind === 'sheriff' && targets) return `${targets}获得警徽。`
  if (event.kind === 'exile' && targets) return `${targets}${event.outcome ?? '被放逐'}。`
  return event.detail
}

const downloadJson = () => {
  const data = JSON.stringify(
    {
      mode: 'dual',
      config: game.config,
      assignments: game.assignments,
      moderatorRole: game.moderatorRole,
      goldBabyMarkers: game.goldBabyMarkers,
      deadIdentityKeys: game.deadIdentityKeys,
      result: game.result,
    },
    null,
    2,
  )
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'night-light-dual-game.json'
  link.click()
  URL.revokeObjectURL(url)
}

const replay = async () => {
  game.replaySameConfig()
  await router.push('/dual/game')
}

const home = async () => {
  game.$reset()
  appGame.returnHome()
  await router.push('/')
}
</script>

<template>
  <div class="content-page summary-page">
    <header class="summary-hero">
      <div class="summary-emblem" aria-hidden="true">
        <svg viewBox="0 0 110 110">
          <path d="M59 10a39 39 0 1 0 34 58 45 45 0 0 1-34-58Z" />
          <path d="m33 74 12 12 30-34" />
        </svg>
      </div>
      <span class="demo-badge">双身份演示结束</span>
      <h1>{{ winnerLabel }}</h1>
      <p>1号上帝牌、玩家上下牌与每次行动发生时的身份，都已写入复盘。</p>
    </header>

    <template v-if="game.result">
      <section class="winner-panel">
        <span>本局结果</span>
        <strong>{{ winnerLabel }}</strong>
        <p>{{ result.reason }}</p>
        <div>
          <span>游戏轮数</span><b>{{ result.rounds }} 轮</b>
        </div>
      </section>

      <section class="summary-section" aria-labelledby="dual-players-title">
        <div class="section-heading-row">
          <div>
            <span class="section-kicker">全场身份</span>
            <h2 id="dual-players-title">座位最终状态</h2>
          </div>
          <span class="state-legend"><i />生效 <i />死亡</span>
        </div>

        <div class="final-seat-list dual-final-seat-list">
          <article v-for="seat in game.seats" :key="seat" :class="{ dead: game.isPlayerOut(seat) }">
            <span class="final-seat-number">{{ seat }}</span>
            <div class="dual-final-identities">
              <span
                v-for="slot in slotsFor(seat)"
                :key="slot"
                :class="{
                  active: slotState(seat, slot) === '生效中',
                  dead: slotState(seat, slot) === '已死亡',
                }"
              >
                <small>{{ slot === 'god' ? '上帝牌' : slot === 'upper' ? '上牌' : '下牌' }}</small>
                <strong>{{ roleName(seat, slot) }}</strong>
                <b>{{ slotState(seat, slot) }}</b>
              </span>
            </div>
          </article>
        </div>
        <p class="privacy-reminder">
          金宝宝：{{ game.goldBabySeats.join('、') || '无' }}号；1号上帝不参与金宝宝判定
        </p>
      </section>

      <section class="summary-section" aria-labelledby="dual-events-title">
        <span class="section-kicker">演示时间线</span>
        <h2 id="dual-events-title">关键事件</h2>
        <ol class="event-list">
          <li v-for="(event, index) in result.events" :key="event.id">
            <span>{{ index + 1 }}</span>
            <div>
              <strong>{{ event.label }}</strong>
              <p>{{ reviewDetail(event) }}</p>
            </div>
          </li>
        </ol>
      </section>

      <aside class="mock-warning">
        <strong>当前规则边界</strong>
        <p>狼美人、狼王、猎人与禁言长老的特殊技能仍等待规则定稿；身份与普通行动已可登记和复盘。</p>
      </aside>

      <div class="summary-actions">
        <AppButton block @click="downloadJson">导出当局 JSON</AppButton>
        <AppButton block variant="secondary" @click="replay">使用相同配置重新演示</AppButton>
        <AppButton block variant="quiet" @click="home">返回首页</AppButton>
      </div>
    </template>
  </div>
</template>
