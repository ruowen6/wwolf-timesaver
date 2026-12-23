<script setup lang="ts">
import { computed } from 'vue'
import DualBallotBoard from '@/components/dual/DualBallotBoard.vue'
import DualVoteTally from '@/components/dual/DualVoteTally.vue'
import SeatGrid from '@/components/game/SeatGrid.vue'
import type { SeatView } from '@/domain/game'
import { renderSheriffAnnouncement } from '@/i18n'
import { useDualGameStore } from '@/stores/dualGame'

/** Seats marked as withdrawing but not confirmed yet. */
const props = defineProps<{ withdrawing: number[]; describedBy?: string }>()
defineEmits<{ 'update:withdrawing': [value: number[]] }>()

const game = useDualGameStore()
const election = computed(() => game.sheriffElection)
const onPkStage = computed(() => election.value.pkSeats.length > 0)

const seatViewsWith = (view: (seat: number) => Omit<SeatView, 'number'>) =>
  game.seats.map((number): SeatView => {
    if (!game.activeIdentityBySeat(number)) return { number, dead: true }
    // Her lower card counts as not activated until the election is over.
    if (election.value.explodedSeats.includes(number)) {
      return { number, statusLabel: '已自爆', unavailableReason: '自爆后不再参加竞选和投票' }
    }
    if (number === 1) return { number, statusLabel: '不参与', unavailableReason: '上帝不参选、不投票' }
    return { number, ...view(number) }
  })

const signupSeats = computed(() =>
  seatViewsWith((seat) => ({
    statusLabel: election.value.enrolledSeats.includes(seat) ? '上警' : '未上警',
  })),
)
const speechSeats = computed(() =>
  seatViewsWith((seat) => {
    if (game.sheriffCandidateSeats.includes(seat)) {
      return { statusLabel: props.withdrawing.includes(seat) ? '要退水' : '竞选中' }
    }
    return election.value.withdrawnSeats.includes(seat)
      ? { statusLabel: '已退水', unavailableReason: '已经退水' }
      : { statusLabel: '未上警', unavailableReason: '没有上警' }
  }),
)
/** Voters get their ballot as the label; this covers everyone who cannot vote this round. */
const voteSeats = computed(() =>
  seatViewsWith((seat) => {
    if (onPkStage.value) return { statusLabel: 'PK 台', unavailableReason: 'PK 台上的玩家不能投票' }
    return election.value.withdrawnSeats.includes(seat)
      ? { statusLabel: '已退水', unavailableReason: '退水的玩家首轮不能投票' }
      : { statusLabel: '竞选中', unavailableReason: '竞选中的玩家不能投票' }
  }),
)
const announcement = computed(() =>
  election.value.outcome
    ? renderSheriffAnnouncement(election.value.outcome, election.value.voteCount, 'zh-CN')
    : '',
)
</script>

<template>
  <section class="game-control" aria-label="警长竞选" :data-sheriff-stage="election.stage">
    <template v-if="election.stage === 'signup'">
      <div class="control-heading">
        <strong>点选上警的玩家</strong>
        <span>已选 {{ election.enrolledSeats.length }} 人</span>
      </div>
      <SeatGrid
        :model-value="election.enrolledSeats"
        :seats="signupSeats"
        :max="game.playerSeats.length"
        label="选择上警的玩家"
        layout="round-table"
        center-label="上警"
        :described-by="describedBy"
        @update:model-value="game.setSheriffSignupDraft"
      />
    </template>

    <div v-else-if="election.stage === 'speeches' && onPkStage" class="resolution-card">
      <span class="resolution-icon" aria-hidden="true">PK</span>
      <div>
        <strong>{{ game.sheriffCandidateSeats.map((seat) => `${seat} 号`).join('、') }}在 PK 台上</strong>
        <p>
          不能再退水，也不能投票。其她玩家都可以投票，包括已经退水的玩家{{
            election.explodedSeats.length
              ? `；自爆的 ${election.explodedSeats.join('、')} 号除外`
              : ''
          }}。
        </p>
      </div>
    </div>

    <template v-else-if="election.stage === 'speeches'">
      <div class="control-heading">
        <strong>有人退水时点选她</strong>
        <span>还有 {{ game.sheriffCandidateSeats.length }} 人竞选</span>
      </div>
      <SeatGrid
        :model-value="withdrawing"
        :seats="speechSeats"
        :max="game.playerSeats.length"
        label="选择退水的玩家"
        layout="round-table"
        center-label="竞选发言"
        :described-by="describedBy"
        @update:model-value="$emit('update:withdrawing', $event)"
      />
    </template>

    <DualBallotBoard
      v-else-if="election.stage === 'vote'"
      :model-value="game.sheriffBallots"
      :seats="voteSeats"
      :voter-seats="game.sheriffVoterSeats"
      :candidate-seats="game.sheriffCandidateSeats"
      :tally="game.countSheriffBallots(game.sheriffBallots)"
      center-label="警长投票"
      :described-by="describedBy"
      @update:model-value="game.setSheriffBallotDraft"
    />

    <template v-else>
      <div class="dawn-result vote-announcement" aria-live="polite">
        <span>请向全场宣布</span>
        <strong data-testid="dual-sheriff-announcement">{{ announcement }}</strong>
      </div>
      <DualVoteTally
        v-if="election.voteCount"
        :record="election.voteCount"
        :title="onPkStage ? 'PK 重投票数' : '警长票数'"
      />
    </template>
  </section>
</template>
