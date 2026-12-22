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
  bombShotRuleRequired: string
  bombShotRuleTitle: string
  bombShotRuleDescription: string
  bombShotRuleAria: string
  allow: string
  forbid: string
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
