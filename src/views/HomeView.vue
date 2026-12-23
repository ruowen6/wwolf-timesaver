<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ActionConfirmDialog from '@/components/common/ActionConfirmDialog.vue'
import AppButton from '@/components/common/AppButton.vue'
import { renderWinner } from '@/i18n'
import { useDualGameStore } from '@/stores/dualGame'
import { useDualSaveStore } from '@/stores/dualSave'
import { useGameStore } from '@/stores/game'

const router = useRouter()
const game = useGameStore()
const dualGame = useDualGameStore()
const save = useDualSaveStore()
const isDualMode = computed(() => game.mode === 'dual')
const confirmingRemoval = ref(false)
const savedDescription = computed(() => {
  if (!save.summary) return ''
  const { round, savedAt, winner } = save.summary
  const time = new Date(savedAt).toLocaleString('zh-CN', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  const progress =
    winner === null
      ? `进行到第 ${round} 轮`
      : winner === 'ongoing'
        ? '已结束，未判定胜负'
        : `已结束，${renderWinner(winner, 'zh-CN')}`
  return `${progress} · ${time}保存`
})

onMounted(() => save.refresh())

const resumeGame = async () => {
  if (save.resume()) await router.push(save.summary?.winner ? '/dual/summary' : '/dual/game')
}

const removeSave = () => {
  save.remove()
  confirmingRemoval.value = false
}

const createGame = async () => {
  game.createGame()
  if (isDualMode.value) {
    dualGame.$reset()
    await router.push('/dual/setup')
    return
  }
  await router.push('/setup')
}
</script>

<template>
  <div class="home-page">
    <section class="home-hero">
      <div class="brand-illustration" aria-hidden="true">
        <svg viewBox="0 0 280 250">
          <path
            class="forest-back"
            d="M7 213 43 140l20 41 33-94 38 88 28-116 43 118 27-60 42 96Z"
          />
          <path class="moon" d="M179 28a55 55 0 1 0 54 78 63 63 0 0 1-54-78Z" />
          <path class="moon-eye" d="M175 72c8-7 17-7 25 0M184 88c4 3 8 3 12 0" />
          <path class="lamp-glow" d="M96 151c0-24 19-44 43-44s44 20 44 44v55H96v-55Z" />
          <path class="lamp" d="M110 167h58l10 50H100l10-50Zm8-26h42l8 26h-58l8-26Z" />
          <circle class="lamp-light" cx="139" cy="179" r="10" />
          <path class="ground" d="M35 217c48-12 167-12 213 0" />
        </svg>
        <span class="illustration-note">你的夜间主持搭档</span>
      </div>

      <div class="home-copy">
        <span class="product-pill">{{
          isDualMode ? '双身份 · 规则定义中' : '单身份 · 单设备 · Phase 1'
        }}</span>
        <h1>夜灯</h1>
        <p class="home-tagline">让每一句主持词，都在恰好的时候亮起。</p>
        <p v-if="!isDualMode" class="home-description">
          为线下狼人杀上帝准备的引导式助手。角色睁眼时同步登记身份，主持与记录一路完成。
        </p>
        <p v-else class="home-description">
          上牌先行、下牌接替。登记两张身份，跟随当前生效牌主持行动，并分别追踪每条生命。
        </p>
        <section
          v-if="isDualMode && (save.summary || save.problem)"
          class="saved-game"
          aria-label="上一局存档"
          data-testid="dual-saved-game"
        >
          <template v-if="save.summary">
            <strong>{{ save.summary.winner ? '上一局的复盘' : '上一局还没结束' }}</strong>
            <small>{{ savedDescription }}</small>
            <AppButton block data-testid="dual-resume" @click="resumeGame">
              {{ save.summary.winner ? '查看上一局复盘' : '继续上一局' }}
            </AppButton>
          </template>
          <template v-else>
            <strong>上一局存档无法读取</strong>
            <small>{{
              save.problem === 'incompatible'
                ? '这份存档来自不兼容的版本，不能继续。删除后不影响开始新游戏。'
                : '存档内容已损坏，不能继续。删除后不影响开始新游戏。'
            }}</small>
          </template>
          <AppButton
            block
            variant="quiet"
            data-testid="dual-remove-save"
            @click="confirmingRemoval = true"
            >删除存档</AppButton
          >
        </section>
        <AppButton
          block
          :variant="isDualMode && save.summary ? 'secondary' : 'primary'"
          data-testid="create-game"
          @click="createGame"
        >
          {{ isDualMode ? '开始双身份游戏' : '创建新游戏' }}
          <span aria-hidden="true">→</span>
        </AppButton>
        <p v-if="isDualMode" class="mode-notice" role="status">
          第一套固定 7 人、13 张身份牌板子；尚未定稿的角色技能会在流程中明确提示。
        </p>
        <p class="privacy-note">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z" />
            <path d="m9 12 2 2 4-5" />
          </svg>
          {{
            isDualMode
              ? '本地运行，不会上传。对局每一步自动保存在这台设备的浏览器里。'
              : '本地运行，身份与选择不会上传。Phase 1 暂不保存刷新后的进度。'
          }}
        </p>
      </div>
    </section>

    <ActionConfirmDialog
      :open="confirmingRemoval"
      title="删除上一局存档吗？"
      description="身份、行动和复盘记录都会从这台设备删除，无法恢复。"
      confirm-label="删除存档"
      tone="danger"
      @cancel="confirmingRemoval = false"
      @confirm="removeSave"
    />

    <section class="how-it-works" aria-labelledby="how-title">
      <span class="section-kicker">一盏灯，带完一局</span>
      <h2 id="how-title">专注当下，不再记满脑子流程</h2>
      <ol>
        <li><span>1</span><strong>快速配置</strong><small>选择板子与地方规则</small></li>
        <li><span>2</span><strong>逐步主持</strong><small>大字提词和明确操作</small></li>
        <li><span>3</span><strong>清楚收尾</strong><small>汇总状态与关键事件</small></li>
      </ol>
    </section>
  </div>
</template>
