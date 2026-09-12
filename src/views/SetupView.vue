<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import ActionConfirmDialog from '@/components/common/ActionConfirmDialog.vue'
import AppButton from '@/components/common/AppButton.vue'
import RoleCard from '@/components/game/RoleCard.vue'
import type { LocalRules, VictoryMode } from '@/domain/game'
import { demoBoard } from '@/mocks/demoBoard'
import { useGameStore } from '@/stores/game'

const router = useRouter()
const game = useGameStore()
const rules = reactive<LocalRules>({ ...game.config.rules })
const showConfirm = ref(false)

const setBoolean = (key: keyof Omit<LocalRules, 'victoryMode'>, value: boolean) => {
  rules[key] = value
}

const setVictory = (value: VictoryMode) => {
  rules.victoryMode = value
}

const confirmSetup = async () => {
  game.updateRules({ ...rules })
  game.confirmConfig()
  showConfirm.value = false
  await router.push('/game')
}
</script>

<template>
  <div class="content-page setup-page">
    <header class="page-heading">
      <span class="section-kicker">第 1 步 · 准备开局</span>
      <h1>先把今晚的规则说清楚</h1>
      <p>固定演示板已经就位。你只需确认这组地方规则。</p>
    </header>

    <section class="board-feature" aria-labelledby="board-title">
      <div class="board-feature__top">
        <div>
          <span class="demo-badge">演示板子</span>
          <h2 id="board-title">{{ demoBoard.name }}</h2>
          <p>{{ demoBoard.description }}</p>
        </div>
        <div class="player-count">
          <strong>{{ demoBoard.playerCount }}</strong
          ><span>位玩家</span>
        </div>
      </div>
      <div class="camp-summary">
        <span><i class="camp-dot camp-dot--wolf" />狼人阵营 3 人</span>
        <span><i class="camp-dot camp-dot--good" />好人阵营 6 人</span>
      </div>
      <div class="role-list">
        <RoleCard v-for="role in demoBoard.roles" :key="role.id" :role="role" compact />
      </div>
    </section>

    <section class="rules-section" aria-labelledby="rules-title">
      <div class="section-heading-row">
        <div>
          <span class="section-kicker">本局偏好</span>
          <h2 id="rules-title">地方规则</h2>
        </div>
        <span class="prototype-label">原型配置</span>
      </div>
      <p class="rules-disclaimer">
        以下是可交互的演示值，仅用于验证配置体验；正式默认值仍以定稿规则集为准。
      </p>

      <div class="rule-list">
        <div class="rule-row">
          <div><strong>女巫首夜自救</strong><small>首夜被狼刀时，能否对自己使用解药</small></div>
          <div class="segment-control" role="group" aria-label="女巫首夜自救">
            <button
              :class="{ active: rules.witchFirstNightSelfSave }"
              type="button"
              @click="setBoolean('witchFirstNightSelfSave', true)"
            >
              允许
            </button>
            <button
              :class="{ active: !rules.witchFirstNightSelfSave }"
              type="button"
              @click="setBoolean('witchFirstNightSelfSave', false)"
            >
              禁止
            </button>
          </div>
        </div>
        <div class="rule-row">
          <div><strong>女巫非首夜自救</strong><small>第二夜起被狼刀时，能否自救</small></div>
          <div class="segment-control" role="group" aria-label="女巫非首夜自救">
            <button
              :class="{ active: rules.witchLaterSelfSave }"
              type="button"
              @click="setBoolean('witchLaterSelfSave', true)"
            >
              允许
            </button>
            <button
              :class="{ active: !rules.witchLaterSelfSave }"
              type="button"
              @click="setBoolean('witchLaterSelfSave', false)"
            >
              禁止
            </button>
          </div>
        </div>
        <div class="rule-row">
          <div><strong>女巫同夜双药</strong><small>同一夜是否可以同时使用解药和毒药</small></div>
          <div class="segment-control" role="group" aria-label="女巫同夜双药">
            <button
              :class="{ active: rules.witchDoublePotion }"
              type="button"
              @click="setBoolean('witchDoublePotion', true)"
            >
              允许
            </button>
            <button
              :class="{ active: !rules.witchDoublePotion }"
              type="button"
              @click="setBoolean('witchDoublePotion', false)"
            >
              禁止
            </button>
          </div>
        </div>
        <div class="rule-row">
          <div>
            <strong>猎人被毒后开枪</strong><small>因女巫毒药离场时，猎人能否发动技能</small>
          </div>
          <div class="segment-control" role="group" aria-label="猎人被毒后开枪">
            <button
              :class="{ active: rules.hunterCanShootWhenPoisoned }"
              type="button"
              @click="setBoolean('hunterCanShootWhenPoisoned', true)"
            >
              允许
            </button>
            <button
              :class="{ active: !rules.hunterCanShootWhenPoisoned }"
              type="button"
              @click="setBoolean('hunterCanShootWhenPoisoned', false)"
            >
              禁止
            </button>
          </div>
        </div>
        <div class="rule-row rule-row--stacked">
          <div><strong>胜利条件</strong><small>仅展示配置摘要，不执行正式胜负判断</small></div>
          <div class="victory-options" role="radiogroup" aria-label="胜利条件">
            <button
              type="button"
              role="radio"
              :aria-checked="rules.victoryMode === 'edge'"
              :class="{ active: rules.victoryMode === 'edge' }"
              @click="setVictory('edge')"
            >
              <span class="radio-mark" />
              <span><strong>屠边</strong><small>村民或神职任一边全部离场，狼人获胜</small></span>
            </button>
            <button
              type="button"
              role="radio"
              :aria-checked="rules.victoryMode === 'city'"
              :class="{ active: rules.victoryMode === 'city' }"
              @click="setVictory('city')"
            >
              <span class="radio-mark" />
              <span><strong>屠城</strong><small>所有好人全部离场，狼人获胜</small></span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="victory-note">
      <span aria-hidden="true">✓</span>
      <div>
        <strong>好人胜利摘要</strong>
        <p>所有普通狼人离场。Phase 1 只展示摘要，不进行规则计算。</p>
      </div>
    </section>

    <div class="sticky-actions">
      <AppButton variant="quiet" @click="router.push('/')">返回首页</AppButton>
      <AppButton data-testid="confirm-setup" @click="showConfirm = true">确认配置</AppButton>
    </div>

    <ActionConfirmDialog
      :open="showConfirm"
      title="用这套配置进入第一夜吗？"
      description="角色第一次睁眼时，直接登记身份并继续行动，不再单独进行一轮身份确认。"
      confirm-label="进入第一夜"
      @cancel="showConfirm = false"
      @confirm="confirmSetup"
    />
  </div>
</template>
