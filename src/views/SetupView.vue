<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import ActionConfirmDialog from '@/components/common/ActionConfirmDialog.vue'
import AppButton from '@/components/common/AppButton.vue'
import RoleLibraryCard from '@/components/setup/RoleLibraryCard.vue'
import type { LocalRules, RoleId, VictoryMode } from '@/domain/game'
import { demoBoard, roleById, roleCountLimits, roleLibraryGroups } from '@/mocks/demoBoard'
import { useGameStore } from '@/stores/game'

const router = useRouter()
const game = useGameStore()
const rules = reactive<LocalRules>({ ...game.config.rules })
const playerCount = ref(game.config.playerCount)
const roleCounts = reactive<Record<RoleId, number>>({ ...game.config.roleCounts })
const showConfirm = ref(false)
const playerOptions = Array.from({ length: 10 }, (_, index) => index + 6)

const roleTotal = computed(() =>
  Object.values(roleCounts).reduce((total, count) => total + count, 0),
)
const wolfTotal = computed(() => roleCounts.wolf)
const godTotal = computed(() => roleCounts.seer + roleCounts.witch + roleCounts.hunter)
const goodTotal = computed(() => godTotal.value + roleCounts.villager)
const configurationErrors = computed(() => {
  const errors: string[] = []
  if (roleTotal.value !== playerCount.value) {
    const difference = Math.abs(playerCount.value - roleTotal.value)
    errors.push(
      roleTotal.value < playerCount.value
        ? `还需添加 ${difference} 张身份牌`
        : `需要移除 ${difference} 张身份牌`,
    )
  }
  if (wolfTotal.value === 0) errors.push('至少需要 1 张普通狼人')
  if (goodTotal.value === 0) errors.push('至少需要 1 张好人身份')
  return errors
})
const canConfirm = computed(() => configurationErrors.value.length === 0)

const setBoolean = (key: keyof Omit<LocalRules, 'victoryMode'>, value: boolean) => {
  rules[key] = value
}

const setVictory = (value: VictoryMode) => {
  rules.victoryMode = value
}

const setRoleCount = (roleId: RoleId, value: number) => {
  const safeValue = Number.isFinite(value) ? Math.trunc(value) : 0
  roleCounts[roleId] = Math.min(roleCountLimits[roleId], Math.max(0, safeValue))
}

const setPlayerCount = (value: number) => {
  const safeValue = Number.isFinite(value) ? Math.trunc(value) : demoBoard.playerCount
  const nextCount = Math.min(15, Math.max(6, safeValue))
  const difference = nextCount - playerCount.value
  playerCount.value = nextCount
  setRoleCount('villager', roleCounts.villager + difference)
}

const groupCount = (roleIds: RoleId[]) =>
  roleIds.reduce((total, roleId) => total + roleCounts[roleId], 0)

const confirmSetup = async () => {
  if (!canConfirm.value) return
  game.updateSetup(playerCount.value, roleCounts, { ...rules })
  game.confirmConfig()
  showConfirm.value = false
  await router.push('/game')
}
</script>

<template>
  <div class="content-page setup-page">
    <header class="page-heading">
      <span class="section-kicker">第 1 步 · 准备开局</span>
      <h1>先把今晚的板子配好</h1>
      <p>选择人数，再从角色库加入实体身份牌；数量与座位一致后即可开局。</p>
    </header>

    <section class="board-feature board-builder" aria-labelledby="board-title">
      <div class="board-feature__top">
        <div>
          <span class="demo-badge">可配置演示板</span>
          <h2 id="board-title">玩家人数</h2>
          <p>快捷选择 6–15 人，也可以直接输入。</p>
        </div>
        <div class="player-count" aria-live="polite">
          <strong>{{ playerCount }}</strong
          ><span>位玩家</span>
        </div>
      </div>

      <div class="player-picker">
        <div class="player-count-options" aria-label="选择玩家人数">
          <button
            v-for="count in playerOptions"
            :key="count"
            type="button"
            :data-player-count="count"
            :class="{ active: playerCount === count }"
            :aria-pressed="playerCount === count"
            @click="setPlayerCount(count)"
          >
            {{ count }}
          </button>
        </div>
        <label class="player-count-field">
          <span>直接输入</span>
          <span class="number-input-shell">
            <input
              type="number"
              inputmode="numeric"
              min="6"
              max="15"
              :value="playerCount"
              aria-label="直接输入玩家人数"
              @change="setPlayerCount(Number(($event.target as HTMLInputElement).value))"
            />
            <small>人</small>
          </span>
        </label>
      </div>

      <div class="camp-summary camp-summary--three">
        <span><i class="camp-dot camp-dot--wolf" />狼人 {{ wolfTotal }}</span>
        <span><i class="camp-dot camp-dot--god" />神职 {{ godTotal }}</span>
        <span><i class="camp-dot camp-dot--villager" />村民 {{ roleCounts.villager }}</span>
      </div>

      <div
        id="config-validation"
        class="composition-status"
        :class="{ 'composition-status--ready': canConfirm }"
        role="status"
      >
        <span aria-hidden="true">{{ canConfirm ? '✓' : '!' }}</span>
        <div>
          <strong>身份牌 {{ roleTotal }} / {{ playerCount }}</strong>
          <small>{{
            canConfirm ? '数量刚好，可以进入第一夜' : configurationErrors.join('；')
          }}</small>
        </div>
      </div>

      <div class="role-library-heading">
        <div>
          <span class="section-kicker">角色库</span>
          <h2>按阵营选择身份牌</h2>
        </div>
        <small>点角色卡即可添加一张</small>
      </div>

      <div class="role-library">
        <details
          v-for="group in roleLibraryGroups"
          :key="group.id"
          class="role-library-group"
          :open="group.defaultOpen"
        >
          <summary>
            <span
              class="role-group-mark"
              :class="`role-group-mark--${group.id}`"
              aria-hidden="true"
            />
            <span>
              <strong>{{ group.name }}</strong>
              <small>{{ group.description }}</small>
            </span>
            <b>{{ groupCount(group.roleIds) }} 张</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="role-library-grid">
            <RoleLibraryCard
              v-for="roleId in group.roleIds"
              :key="roleId"
              :data-role-card="roleId"
              :role="roleById[roleId]"
              :count="roleCounts[roleId]"
              :max="roleCountLimits[roleId]"
              @increment="setRoleCount(roleId, roleCounts[roleId] + 1)"
              @decrement="setRoleCount(roleId, roleCounts[roleId] - 1)"
              @remove="setRoleCount(roleId, 0)"
              @set-count="setRoleCount(roleId, $event)"
            />
          </div>
        </details>
      </div>
    </section>

    <section class="rules-section" aria-labelledby="rules-title">
      <div class="section-heading-row">
        <div>
          <span class="section-kicker">本局偏好</span>
          <h2 id="rules-title">按角色设置地方规则</h2>
        </div>
        <span class="prototype-label">原型配置</span>
      </div>
      <p class="rules-disclaimer">
        以下是可交互的演示值，仅用于验证配置体验；正式默认值仍以定稿规则集为准。
      </p>

      <div class="rule-clusters">
        <details class="rule-cluster" open>
          <summary>
            <span class="rule-role-mark">M</span>
            <span><strong>女巫</strong><small>自救与药剂使用</small></span>
            <b>3 项</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="rule-list">
            <div class="rule-row">
              <div><strong>首夜自救</strong><small>首夜被狼刀时，能否对自己使用解药</small></div>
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
              <div><strong>非首夜自救</strong><small>第二夜起被狼刀时，能否自救</small></div>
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
              <div><strong>同夜双药</strong><small>同一夜是否可以同时使用解药和毒药</small></div>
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
          </div>
        </details>

        <details class="rule-cluster">
          <summary>
            <span class="rule-role-mark rule-role-mark--hunter">H</span>
            <span><strong>猎人</strong><small>离场技能</small></span>
            <b>1 项</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="rule-list">
            <div class="rule-row">
              <div>
                <strong>被毒后开枪</strong><small>因女巫毒药离场时，猎人能否发动技能</small>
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
          </div>
        </details>

        <details class="rule-cluster" open>
          <summary>
            <span class="rule-role-mark rule-role-mark--global">旗</span>
            <span><strong>全局胜负</strong><small>狼人胜利判定</small></span>
            <b>1 项</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="rule-list">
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
                  <span
                    ><strong>屠边</strong><small>村民或神职任一边全部离场，狼人获胜</small></span
                  >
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
        </details>
      </div>
    </section>

    <section class="victory-note">
      <span aria-hidden="true">✓</span>
      <div>
        <strong>好人胜利摘要</strong>
        <p>所有狼人离场。当前仍是演示脚本，不进行正式规则计算。</p>
      </div>
    </section>

    <div class="sticky-actions">
      <AppButton variant="quiet" @click="router.push('/')">返回首页</AppButton>
      <AppButton
        data-testid="confirm-setup"
        :disabled="!canConfirm"
        aria-describedby="config-validation"
        @click="showConfirm = true"
        >确认配置</AppButton
      >
    </div>

    <ActionConfirmDialog
      :open="showConfirm"
      title="用这套配置进入第一夜吗？"
      :description="`${playerCount} 人、${roleTotal} 张身份牌。角色第一次睁眼时直接登记身份并继续行动。`"
      confirm-label="进入第一夜"
      @cancel="showConfirm = false"
      @confirm="confirmSetup"
    />
  </div>
</template>
