<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import ActionConfirmDialog from '@/components/common/ActionConfirmDialog.vue'
import AppButton from '@/components/common/AppButton.vue'
import DualRoleLibraryCard from '@/components/dual/DualRoleLibraryCard.vue'
import { firstDualBoardPreset } from '@/domain/dualBoardPresets'
import type { DualGameConfig, DualMatchVariantDraft, DualRoleId } from '@/domain/dualGame'
import {
  confirmMatchVariants,
  participantIdentityCount,
  participantSeatCount,
} from '@/domain/dualGame'
import { defaultDualConfig } from '@/mocks/dualBoard'
import { localeMessages } from '@/i18n'
import { dualRoleById, dualRoleGroups } from '@/presentation/dualCards'
import { useDualGameStore } from '@/stores/dualGame'
import { useDualSaveStore } from '@/stores/dualSave'

const router = useRouter()
const game = useDualGameStore()
const save = useDualSaveStore()
const ui = localeMessages['zh-CN'].ui
const participantCount = ref(7)
const roleCounts = reactive<Record<DualRoleId, number>>({
  ...firstDualBoardPreset.cardCounts,
})
const rules = reactive<DualMatchVariantDraft>({
  ...game.config.variants,
  rolePriority: [...game.config.variants.rolePriority],
})
const showConfirm = ref(false)
const participantOptions = [7]
const roleLimits: Record<DualRoleId, number> = {
  wolf: 15,
  wolf_beauty: 3,
  wolf_king: 3,
  hidden_wolf: 1,
  seer: 1,
  witch: 1,
  hunter: 1,
  elder: 3,
  crow: 1,
  gravedigger: 1,
  sequence_prince: 1,
  bomb: 1,
  idiot: 1,
  old_rogue: 1,
  villager: 29,
}

const identityCount = computed(() => participantIdentityCount(participantCount.value))
const seatCount = computed(() => participantSeatCount(participantCount.value))
const roleTotal = computed(() =>
  Object.values(roleCounts).reduce((total, count) => total + count, 0),
)
const wolfTotal = computed(
  () => roleCounts.wolf + roleCounts.wolf_beauty + roleCounts.wolf_king + roleCounts.hidden_wolf,
)
const godTotal = computed(() => roleCounts.seer + roleCounts.witch + roleCounts.hunter)
const civilianTotal = computed(() =>
  ['elder', 'crow', 'gravedigger', 'sequence_prince', 'bomb', 'idiot', 'old_rogue', 'villager']
    .map((roleId) => roleCounts[roleId as DualRoleId])
    .reduce((total, count) => total + count, 0),
)
const configurationErrors = computed(() => {
  const errors: string[] = []
  if (roleTotal.value !== identityCount.value) {
    const difference = Math.abs(identityCount.value - roleTotal.value)
    errors.push(
      roleTotal.value < identityCount.value
        ? `还需添加 ${difference} 张身份牌`
        : `需要移除 ${difference} 张身份牌`,
    )
  }
  if (!wolfTotal.value) errors.push('至少需要 1 张狼人阵营身份')
  if (rules.goldBabyLimit < 1) errors.push('金宝宝上限不能小于 1')
  if (rules.bombDeathAllowsSkills === null) errors.push(ui.bombSkillRuleRequired)
  return errors
})
const canConfirm = computed(() => configurationErrors.value.length === 0)

const setParticipantCount = (value: number) => {
  const safeValue = Number.isFinite(value) ? Math.trunc(value) : defaultDualConfig.participantCount
  const nextCount = Math.min(15, Math.max(6, safeValue))
  const difference = participantIdentityCount(nextCount) - identityCount.value
  participantCount.value = nextCount
  setRoleCount('villager', roleCounts.villager + difference)
}

const setRoleCount = (roleId: DualRoleId, value: number) => {
  const safeValue = Number.isFinite(value) ? Math.trunc(value) : 0
  roleCounts[roleId] = Math.min(roleLimits[roleId], Math.max(0, safeValue))
}

const groupCount = (roleIds: DualRoleId[]) =>
  roleIds.reduce((total, roleId) => total + roleCounts[roleId], 0)

const setBoolean = (
  key: keyof Omit<
    DualMatchVariantDraft,
    'goldBabyLimit' | 'rolePriority' | 'bombDeathAllowsSkills'
  >,
  value: boolean,
) => {
  rules[key] = value
}

const movePriority = (roleId: DualRoleId, direction: -1 | 1) => {
  const index = rules.rolePriority.indexOf(roleId)
  const target = index + direction
  if (index < 0 || target < 0 || target >= rules.rolePriority.length) return
  const next = [...rules.rolePriority]
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  rules.rolePriority = next
}

const overwritesUnfinishedGame = computed(() => save.summary !== null && !save.summary.winner)
onMounted(() => save.refresh())

const confirmSetup = async () => {
  if (!canConfirm.value) return
  const config: DualGameConfig = {
    schemaVersion: 1,
    rulesetId: 'dual-first-13',
    boardPresetId: firstDualBoardPreset.id,
    participantCount: participantCount.value,
    seatCount: seatCount.value,
    identityCount: identityCount.value,
    cardCounts: { ...roleCounts },
    variants: confirmMatchVariants({ ...rules, rolePriority: [...rules.rolePriority] }),
  }
  game.configure(config)
  showConfirm.value = false
  await router.push('/dual/game')
}
</script>

<template>
  <div class="content-page setup-page">
    <header class="page-heading">
      <span class="section-kicker">双身份 · 第 1 步</span>
      <h1>先把今晚的板子配好</h1>
      <p>第一期使用固定 7 人、13 张身份牌板子；角色第一次睁眼时同步登记上下牌。</p>
    </header>

    <section class="board-feature board-builder" aria-labelledby="dual-board-title">
      <div class="board-feature__top">
        <div>
          <span class="demo-badge">{{ ui.boardPresetFirst13Name }}</span>
          <h2 id="dual-board-title">固定 7 人板</h2>
          <p>1号固定为上帝并持一张牌；2号起的玩家各有上牌和下牌。</p>
        </div>
        <div class="player-count" aria-live="polite">
          <strong>{{ participantCount }}</strong
          ><span>人 · 含上帝</span>
        </div>
      </div>

      <div class="player-picker">
        <div class="player-count-options" aria-label="选择双身份参与人数">
          <button
            v-for="count in participantOptions"
            :key="count"
            type="button"
            :data-dual-player-count="count"
            :class="{ active: participantCount === count }"
            :aria-pressed="participantCount === count"
            @click="setParticipantCount(count)"
          >
            {{ count }}
          </button>
        </div>
        <label class="player-count-field">
          <span>1号上帝 + {{ seatCount }} 个双牌玩家 · {{ identityCount }} 张牌</span>
          <span class="number-input-shell">
            <input
              type="number"
              inputmode="numeric"
              min="6"
              max="15"
              :value="participantCount"
              disabled
              aria-label="直接输入双身份参与人数"
              @change="setParticipantCount(Number(($event.target as HTMLInputElement).value))"
            />
            <small>人</small>
          </span>
        </label>
      </div>

      <div class="camp-summary camp-summary--three">
        <span><i class="camp-dot camp-dot--wolf" />狼人 {{ wolfTotal }}</span>
        <span><i class="camp-dot camp-dot--god" />神职 {{ godTotal }}</span>
        <span><i class="camp-dot camp-dot--villager" />平民类别 {{ civilianTotal }}</span>
      </div>

      <div
        id="dual-config-validation"
        class="composition-status"
        :class="{ 'composition-status--ready': canConfirm }"
        role="status"
      >
        <span aria-hidden="true">{{ canConfirm ? '✓' : '!' }}</span>
        <div>
          <strong>身份牌 {{ roleTotal }} / {{ identityCount }}</strong>
          <small>{{
            canConfirm ? '牌数正确，可以在角色首次睁眼时登记身份' : configurationErrors.join('；')
          }}</small>
        </div>
      </div>

      <div class="role-library-heading">
        <div>
          <span class="section-kicker">角色库</span>
          <h2>正式固定牌池</h2>
        </div>
        <small>上下牌与上帝牌合计 {{ identityCount }} 张</small>
      </div>

      <div class="role-library">
        <details
          v-for="group in dualRoleGroups"
          :key="group.id"
          class="role-library-group"
          :open="group.defaultOpen"
        >
          <summary>
            <span
              class="role-group-mark"
              :class="`role-group-mark--${group.id === 'civilian' ? 'villager' : group.id}`"
              aria-hidden="true"
            />
            <span
              ><strong>{{ group.name }}</strong
              ><small>{{ group.description }}</small></span
            >
            <b>{{ groupCount(group.roleIds) }} 张</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="role-library-grid">
            <DualRoleLibraryCard
              v-for="roleId in group.roleIds"
              :key="roleId"
              :data-dual-role-card="roleId"
              :role="dualRoleById[roleId]"
              :count="roleCounts[roleId]"
              :max="roleLimits[roleId]"
              @increment="setRoleCount(roleId, roleCounts[roleId] + 1)"
              @decrement="setRoleCount(roleId, roleCounts[roleId] - 1)"
              @remove="setRoleCount(roleId, 0)"
              @set-count="setRoleCount(roleId, $event)"
            />
          </div>
        </details>
      </div>
    </section>

    <section class="rules-section" aria-labelledby="dual-rules-title">
      <div class="section-heading-row">
        <div>
          <span class="section-kicker">本局偏好</span>
          <h2 id="dual-rules-title">按角色设置地方规则</h2>
        </div>
        <span class="prototype-label">双身份规则引擎</span>
      </div>
      <p class="rules-disclaimer">
        已接入固定牌池的夜间目标、状态、死亡技能与资源结算；未在规则文件明确的地方采用界面中标注的最小默认规则。
      </p>

      <div class="rule-clusters">
        <details class="rule-cluster" open>
          <summary>
            <span class="rule-role-mark">狼</span>
            <span><strong>狼人阵营</strong><small>刀穿与狼美人规则</small></span>
            <b>3 项</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="rule-list">
            <div class="rule-row">
              <div>
                <strong>双狼刀穿</strong
                ><small>有双狼玩家参与狼刀时，上帝可在选定目标后选择是否同时刀死上下牌</small>
              </div>
              <div class="segment-control" role="group" aria-label="双狼刀穿">
                <button
                  type="button"
                  :class="{ active: rules.wolfPiercing }"
                  @click="setBoolean('wolfPiercing', true)"
                >
                  启用
                </button>
                <button
                  type="button"
                  :class="{ active: !rules.wolfPiercing }"
                  @click="setBoolean('wolfPiercing', false)"
                >
                  关闭
                </button>
              </div>
            </div>
            <div class="rule-row">
              <div>
                <strong>{{ ui.charmRepeatRuleTitle }}</strong
                ><small>{{ ui.charmRepeatRuleDescription }}</small>
              </div>
              <div class="segment-control" role="group" :aria-label="ui.charmRepeatRuleTitle">
                <button
                  type="button"
                  data-testid="charm-repeat-allowed"
                  :class="{ active: rules.wolfBeautyMayRepeatCharm }"
                  @click="setBoolean('wolfBeautyMayRepeatCharm', true)"
                >
                  {{ ui.charmRepeatAllowed }}
                </button>
                <button
                  type="button"
                  data-testid="charm-repeat-forbidden"
                  :class="{ active: !rules.wolfBeautyMayRepeatCharm }"
                  @click="setBoolean('wolfBeautyMayRepeatCharm', false)"
                >
                  {{ ui.charmRepeatForbidden }}
                </button>
              </div>
            </div>
            <div class="rule-row">
              <div>
                <strong>{{ ui.charmShotRuleTitle }}</strong
                ><small>{{ ui.charmShotRuleDescription }}</small>
              </div>
              <div class="segment-control" role="group" :aria-label="ui.charmShotRuleTitle">
                <button
                  type="button"
                  data-testid="charm-shot-allowed"
                  :class="{ active: rules.charmDeathAllowsShot }"
                  @click="setBoolean('charmDeathAllowsShot', true)"
                >
                  {{ ui.charmShotAllowed }}
                </button>
                <button
                  type="button"
                  data-testid="charm-shot-forbidden"
                  :class="{ active: !rules.charmDeathAllowsShot }"
                  @click="setBoolean('charmDeathAllowsShot', false)"
                >
                  {{ ui.charmShotForbidden }}
                </button>
              </div>
            </div>
          </div>
        </details>

        <details class="rule-cluster" open>
          <summary>
            <span class="rule-role-mark">验</span>
            <span><strong>预言家与女巫</strong><small>信息与自救规则</small></span>
            <b>4 项</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="rule-list">
            <div class="rule-row">
              <div>
                <strong>显示具体身份</strong><small>预言家除好坏外，是否看到目标当前角色</small>
              </div>
              <div class="segment-control" role="group" aria-label="预言家显示具体身份">
                <button
                  type="button"
                  :class="{ active: rules.seerRevealsRole }"
                  @click="setBoolean('seerRevealsRole', true)"
                >
                  显示
                </button>
                <button
                  type="button"
                  :class="{ active: !rules.seerRevealsRole }"
                  @click="setBoolean('seerRevealsRole', false)"
                >
                  只看好坏
                </button>
              </div>
            </div>
            <div class="rule-row">
              <div>
                <strong>女巫首夜自救</strong><small>首夜当前生效牌被刀时能否使用解药</small>
              </div>
              <div class="segment-control" role="group" aria-label="双身份女巫首夜自救">
                <button
                  type="button"
                  :class="{ active: rules.witchFirstNightSelfSave }"
                  @click="setBoolean('witchFirstNightSelfSave', true)"
                >
                  允许
                </button>
                <button
                  type="button"
                  :class="{ active: !rules.witchFirstNightSelfSave }"
                  @click="setBoolean('witchFirstNightSelfSave', false)"
                >
                  禁止
                </button>
              </div>
            </div>
            <div class="rule-row">
              <div>
                <strong>女巫后续夜自救</strong><small>第二夜起是否仍允许当前身份自救</small>
              </div>
              <div class="segment-control" role="group" aria-label="双身份女巫后续夜自救">
                <button
                  type="button"
                  :class="{ active: rules.witchLaterSelfSave }"
                  @click="setBoolean('witchLaterSelfSave', true)"
                >
                  允许
                </button>
                <button
                  type="button"
                  :class="{ active: !rules.witchLaterSelfSave }"
                  @click="setBoolean('witchLaterSelfSave', false)"
                >
                  禁止
                </button>
              </div>
            </div>
            <div class="rule-row">
              <div>
                <strong>女巫同夜双药</strong><small>同一张女巫身份能否在同夜使用解药和毒药</small>
              </div>
              <div class="segment-control" role="group" aria-label="双身份女巫同夜双药">
                <button
                  type="button"
                  :class="{ active: rules.witchCanUseBothPotions }"
                  @click="setBoolean('witchCanUseBothPotions', true)"
                >
                  允许
                </button>
                <button
                  type="button"
                  :class="{ active: !rules.witchCanUseBothPotions }"
                  @click="setBoolean('witchCanUseBothPotions', false)"
                >
                  禁止
                </button>
              </div>
            </div>
          </div>
        </details>

        <details class="rule-cluster" open>
          <summary>
            <span class="rule-role-mark">警</span>
            <span
              ><strong>{{ ui.sheriffRulesName }}</strong
              ><small>{{ ui.sheriffRulesDescription }}</small></span
            >
            <b>{{ rules.sheriffElection ? 4 : 1 }} 项</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="rule-list">
            <div class="rule-row">
              <div>
                <strong>{{ ui.sheriffElectionRuleTitle }}</strong
                ><small>{{ ui.sheriffElectionRuleDescription }}</small>
              </div>
              <div class="segment-control" role="group" :aria-label="ui.sheriffElectionRuleTitle">
                <button
                  type="button"
                  data-testid="sheriff-election-on"
                  :class="{ active: rules.sheriffElection }"
                  @click="setBoolean('sheriffElection', true)"
                >
                  {{ ui.sheriffElectionOn }}
                </button>
                <button
                  type="button"
                  data-testid="sheriff-election-off"
                  :class="{ active: !rules.sheriffElection }"
                  @click="setBoolean('sheriffElection', false)"
                >
                  {{ ui.sheriffElectionOff }}
                </button>
              </div>
            </div>
            <div v-if="rules.sheriffElection" class="rule-row">
              <div>
                <strong>{{ ui.sheriffAllRunRuleTitle }}</strong
                ><small>{{ ui.sheriffAllRunRuleDescription }}</small>
              </div>
              <div class="segment-control" role="group" :aria-label="ui.sheriffAllRunRuleTitle">
                <button
                  type="button"
                  data-testid="sheriff-all-run-speeches"
                  :class="{ active: rules.sheriffSpeechesWhenAllRun }"
                  @click="setBoolean('sheriffSpeechesWhenAllRun', true)"
                >
                  {{ ui.sheriffAllRunSpeeches }}
                </button>
                <button
                  type="button"
                  data-testid="sheriff-all-run-skip"
                  :class="{ active: !rules.sheriffSpeechesWhenAllRun }"
                  @click="setBoolean('sheriffSpeechesWhenAllRun', false)"
                >
                  {{ ui.sheriffAllRunSkip }}
                </button>
              </div>
            </div>
            <div v-if="rules.sheriffElection" class="rule-row">
              <div>
                <strong>{{ ui.silenceCarryRuleTitle }}</strong
                ><small>{{ ui.silenceCarryRuleDescription }}</small>
              </div>
              <div class="segment-control" role="group" :aria-label="ui.silenceCarryRuleTitle">
                <button
                  type="button"
                  data-testid="silence-carry-on"
                  :class="{ active: rules.silenceCarriesOver }"
                  @click="setBoolean('silenceCarriesOver', true)"
                >
                  {{ ui.silenceCarryOn }}
                </button>
                <button
                  type="button"
                  data-testid="silence-carry-off"
                  :class="{ active: !rules.silenceCarriesOver }"
                  @click="setBoolean('silenceCarriesOver', false)"
                >
                  {{ ui.silenceCarryOff }}
                </button>
              </div>
            </div>
            <div v-if="rules.sheriffElection" class="rule-row">
              <div>
                <strong>{{ ui.laterPoisonRuleTitle }}</strong
                ><small>{{ ui.laterPoisonRuleDescription }}</small>
              </div>
              <div class="segment-control" role="group" :aria-label="ui.laterPoisonRuleTitle">
                <button
                  type="button"
                  data-testid="later-poison-shot-allowed"
                  :class="{ active: rules.laterNightPoisonAllowsShot }"
                  @click="setBoolean('laterNightPoisonAllowsShot', true)"
                >
                  {{ ui.laterPoisonShotAllowed }}
                </button>
                <button
                  type="button"
                  data-testid="later-poison-shot-forbidden"
                  :class="{ active: !rules.laterNightPoisonAllowsShot }"
                  @click="setBoolean('laterNightPoisonAllowsShot', false)"
                >
                  {{ ui.laterPoisonShotForbidden }}
                </button>
              </div>
            </div>
          </div>
        </details>

        <details class="rule-cluster">
          <summary>
            <span class="rule-role-mark rule-role-mark--global">双</span>
            <span><strong>双身份全局</strong><small>金宝宝与身份放置</small></span>
            <b>4 项</b>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5" /></svg>
          </summary>
          <div class="rule-list">
            <div class="rule-row">
              <div>
                <strong>金宝宝数量上限</strong><small>登记完全部身份后，超过上限则提示重抽</small>
              </div>
              <span class="number-input-shell"
                ><input
                  v-model.number="rules.goldBabyLimit"
                  type="number"
                  min="1"
                  max="14"
                  aria-label="金宝宝数量上限"
                /><small>人</small></span
              >
            </div>
            <div class="rule-row">
              <div>
                <strong>身份放置优先级</strong><small>启用后，高优先级身份必须放在上牌</small>
              </div>
              <div class="segment-control" role="group" aria-label="身份放置优先级">
                <button
                  type="button"
                  :class="{ active: rules.rolePriorityEnabled }"
                  @click="setBoolean('rolePriorityEnabled', true)"
                >
                  启用
                </button>
                <button
                  type="button"
                  :class="{ active: !rules.rolePriorityEnabled }"
                  @click="setBoolean('rolePriorityEnabled', false)"
                >
                  关闭
                </button>
              </div>
            </div>
            <div class="rule-row">
              <div>
                <strong>{{ ui.dawnOrderRuleTitle }}</strong
                ><small>{{ ui.dawnOrderRuleDescription }}</small>
              </div>
              <div class="segment-control" role="group" :aria-label="ui.dawnOrderRuleTitle">
                <button
                  type="button"
                  data-testid="dawn-shot-first"
                  :class="{ active: !rules.bombBeforeDawnShots }"
                  @click="setBoolean('bombBeforeDawnShots', false)"
                >
                  {{ ui.dawnOrderShotFirst }}
                </button>
                <button
                  type="button"
                  data-testid="dawn-bomb-first"
                  :class="{ active: rules.bombBeforeDawnShots }"
                  @click="setBoolean('bombBeforeDawnShots', true)"
                >
                  {{ ui.dawnOrderBombFirst }}
                </button>
              </div>
            </div>
            <div class="rule-row">
              <div>
                <strong>{{ ui.bombSkillRuleTitle }}</strong
                ><small>{{ ui.bombSkillRuleDescription }}</small>
              </div>
              <div
                class="segment-control"
                role="group"
                :aria-label="ui.bombSkillRuleTitle"
              >
                <button
                  type="button"
                  data-testid="bomb-skills-suppress"
                  :class="{ active: rules.bombDeathAllowsSkills === false }"
                  @click="rules.bombDeathAllowsSkills = false"
                >
                  {{ ui.bombSkillSuppress }}
                </button>
                <button
                  type="button"
                  data-testid="bomb-skills-keep"
                  :class="{ active: rules.bombDeathAllowsSkills === true }"
                  @click="rules.bombDeathAllowsSkills = true"
                >
                  {{ ui.bombSkillKeep }}
                </button>
              </div>
            </div>
            <ol v-if="rules.rolePriorityEnabled" class="dual-priority-list">
              <li v-for="(roleId, index) in rules.rolePriority" :key="roleId">
                <span
                  ><b>{{ index + 1 }}</b
                  >{{ dualRoleById[roleId].name }}</span
                >
                <span>
                  <button
                    type="button"
                    :disabled="index === 0"
                    :aria-label="`提高${dualRoleById[roleId].name}优先级`"
                    @click="movePriority(roleId, -1)"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    :disabled="index === rules.rolePriority.length - 1"
                    :aria-label="`降低${dualRoleById[roleId].name}优先级`"
                    @click="movePriority(roleId, 1)"
                  >
                    ↓
                  </button>
                </span>
              </li>
            </ol>
          </div>
        </details>
      </div>
    </section>

    <section class="victory-note">
      <span aria-hidden="true">✓</span>
      <div>
        <strong>胜负摘要</strong>
        <p>所有玩家狼牌死亡则好人胜利；所有金宝宝两张牌均死亡则狼人胜利。</p>
      </div>
    </section>

    <div class="sticky-actions">
      <AppButton variant="quiet" @click="router.push('/')">返回首页</AppButton>
      <AppButton
        data-testid="confirm-dual-setup"
        :disabled="!canConfirm"
        aria-describedby="dual-config-validation"
        @click="showConfirm = true"
        >开始游戏</AppButton
      >
    </div>

    <ActionConfirmDialog
      :open="showConfirm"
      title="开始这局双身份游戏吗？"
      :description="`${participantCount} 个座位：1号上帝、${seatCount} 个双牌玩家，共${identityCount}张身份牌。角色第一次睁眼时直接登记牌位并继续行动。${overwritesUnfinishedGame ? '上一局还没结束，它的存档会被覆盖。' : ''}`"
      confirm-label="开始游戏"
      @cancel="showConfirm = false"
      @confirm="confirmSetup"
    />
  </div>
</template>
