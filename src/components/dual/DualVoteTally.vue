<script setup lang="ts">
import type { DualVoteRecord } from '@/domain/dualVoting'
import { renderVoteVoters } from '@/i18n'

defineProps<{ record: DualVoteRecord; title: string }>()
</script>

<template>
  <section class="vote-tally" :aria-label="title" data-testid="dual-vote-tally">
    <strong class="vote-tally-title">{{ title }}</strong>
    <ol v-if="record.totals.length">
      <li
        v-for="total in record.totals"
        :key="total.targetSeat"
        :class="{ leading: record.leadingSeats.includes(total.targetSeat) }"
        :data-vote-target="total.targetSeat"
      >
        <span class="vote-tally-count">
          <strong>{{ total.targetSeat }} 号</strong><b>{{ total.votes }} 票</b>
        </span>
        <small>（{{ renderVoteVoters(total, 'zh-CN') }}）</small>
      </li>
    </ol>
    <p v-else>还没有人得票</p>
    <p v-if="record.abstainedSeats.length" data-testid="dual-vote-abstained">
      弃票：{{ record.abstainedSeats.map((seat) => `${seat}号`).join('、') }}
    </p>
  </section>
</template>
