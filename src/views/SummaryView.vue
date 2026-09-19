<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import type { DemoEvent, RoleId } from '@/domain/game'
import { seatNumbers } from '@/domain/game'
import { roleById } from '@/mocks/demoBoard'
import { useGameStore } from '@/stores/game'

const router = useRouter()
const game = useGameStore()

const result = computed(() => game.result!)
const roleFor = (seat: number): RoleId => game.assignments[seat] ?? 'villager'
const describeSeats = (seats: number[] = []) => {
  if (!seats.length) return ''
  const roles = seats.map((seat) => roleFor(seat))
  const firstRole = roles[0]!
  if (roles.every((role) => role === firstRole)) {
    return `${seats.join('、')} 号${roleById[firstRole].name}`
  }
  return seats.map((seat) => `${seat} 号${roleById[roleFor(seat)].name}`).join('、')
}
const reviewDetail = (event: DemoEvent) => {
  const actors = describeSeats(event.actorSeats)
  const targets = describeSeats(event.targetSeats)
  switch (event.kind) {
    case 'identity-sync':
      return `${targets}完成身份登记`
    case 'wolf-target':
      return `${actors}共同选择袭击 ${targets}`
    case 'seer-check':
      return `${actors}查验了 ${targets}，结果为${event.outcome}`
    case 'witch-save':
      return event.outcome === '使用'
        ? `${actors}对 ${targets}使用了解药`
        : `${actors}没有对 ${targets}使用解药`
    case 'witch-poison':
      return event.outcome === '使用' ? `${actors}对 ${targets}使用了毒药` : `${actors}没有使用毒药`
    case 'night-resolve':
      return event.outcome === '平安夜' ? '第一夜无人离场' : `${targets}在第一夜离场`
    case 'exile':
      return `${targets}被记录为最终放逐玩家`
    default:
      return event.detail
  }
}

const replay = async () => {
  game.replaySameConfig()
  await router.push('/game')
}

const home = async () => {
  game.returnHome()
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
      <span class="demo-badge">演示结束</span>
      <h1>完整主持路径，顺利走通</h1>
      <p>这是一份 Phase 1 体验摘要，不是正式规则引擎的结算结果。</p>
    </header>

    <template v-if="game.result">
      <section class="winner-panel">
        <span>模拟获胜阵营</span>
        <strong>{{ result.winner === 'good' ? '好人阵营' : '狼人阵营' }}</strong>
        <p>{{ result.reason }}</p>
        <div>
          <span>模拟轮数</span><b>{{ result.rounds }} 轮</b>
        </div>
      </section>

      <section class="summary-section" aria-labelledby="players-title">
        <div class="section-heading-row">
          <div>
            <span class="section-kicker">全场身份</span>
            <h2 id="players-title">座位最终状态</h2>
          </div>
          <span class="state-legend"><i />存活 <i />离场</span>
        </div>
        <div class="final-seat-list">
          <article
            v-for="seat in seatNumbers(game.config.playerCount)"
            :key="seat"
            :class="{ dead: game.deadSeats.includes(seat) }"
          >
            <span class="final-seat-number">{{ seat }}</span>
            <div>
              <strong>{{ roleById[roleFor(seat)].name }}</strong
              ><small>{{
                roleById[roleFor(seat)].camp === 'wolf' ? '狼人阵营' : '好人阵营'
              }}</small>
            </div>
            <b>{{ game.deadSeats.includes(seat) ? '已离场' : '存活' }}</b>
          </article>
        </div>
      </section>

      <section class="summary-section" aria-labelledby="events-title">
        <span class="section-kicker">演示时间线</span>
        <h2 id="events-title">关键事件</h2>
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
        <strong>请注意</strong>
        <p>死亡、技能与获胜阵营均来自固定演示脚本；不能用于正式对局裁定。</p>
      </aside>

      <div class="summary-actions">
        <AppButton block data-testid="replay-demo" @click="replay">使用相同配置重新演示</AppButton>
        <AppButton block variant="quiet" @click="home">返回首页</AppButton>
      </div>
    </template>
    <section v-else class="mock-warning" role="status">
      <strong>正在返回安全入口</strong>
      <p>演示状态已清理，请稍候。</p>
    </section>
  </div>
</template>
