import type { DualCardId } from '@/domain/dualGame'
import type { DualGameEventType } from '@/domain/dualEvents'

export type SupportedLocale = 'zh-CN' | 'en'

export interface LocalePreferences {
  uiLocale: SupportedLocale
  gameLocale: SupportedLocale
}

export interface CardLocaleEntry {
  name: string
  shortLabel: string
  summary: string
  rulesText: string
}

export interface EventLocaleEntry {
  title: string
  message: string
}

export interface DualPromptMessages {
  'hunter-status': { title: string; instruction: string }
}

export interface DualUiMessages {
  groupWolfName: string
  groupWolfDescription: string
  groupGodName: string
  groupGodDescription: string
  groupCivilianName: string
  groupCivilianDescription: string
  boardPresetFirst13Name: string
  dawnOrderRuleTitle: string
  dawnOrderRuleDescription: string
  dawnOrderShotFirst: string
  dawnOrderBombFirst: string
  bombSkillRuleRequired: string
  bombSkillRuleTitle: string
  bombSkillRuleDescription: string
  bombSkillSuppress: string
  bombSkillKeep: string
  sheriffRulesName: string
  sheriffRulesDescription: string
  sheriffElectionRuleTitle: string
  sheriffElectionRuleDescription: string
  sheriffElectionOn: string
  sheriffElectionOff: string
  sheriffAllRunRuleTitle: string
  sheriffAllRunRuleDescription: string
  sheriffAllRunSpeeches: string
  sheriffAllRunSkip: string
  laterPoisonRuleTitle: string
  laterPoisonRuleDescription: string
  laterPoisonShotForbidden: string
  laterPoisonShotAllowed: string
  silenceCarryRuleTitle: string
  silenceCarryRuleDescription: string
  silenceCarryOn: string
  silenceCarryOff: string
  charmRepeatRuleTitle: string
  charmRepeatRuleDescription: string
  charmRepeatAllowed: string
  charmRepeatForbidden: string
  charmShotRuleTitle: string
  charmShotRuleDescription: string
  charmShotAllowed: string
  charmShotForbidden: string
  endGameTitle: string
  endGameRuling: string
  endGameHint: string
}

export interface LocaleMessages {
  cards: Record<DualCardId, CardLocaleEntry>
  prompts: DualPromptMessages
  events: Record<DualGameEventType, EventLocaleEntry>
  ui: DualUiMessages
}

export const defaultLocalePreferences: LocalePreferences = {
  uiLocale: 'zh-CN',
  gameLocale: 'zh-CN',
}
