import {
  dualCardById,
  dualRoleGroupDefinitions,
} from '@/domain/dualCards'
import type { DualCardDefinition, DualCardId } from '@/domain/dualGame'
import { localeMessages } from '@/i18n'
import type { CardLocaleEntry } from '@/i18n/types'

export type LocalizedDualCardDefinition = DualCardDefinition &
  CardLocaleEntry & {
    name: string
    symbol: string
    description: string
    category: DualCardDefinition['defaultCategory']
  }

const localizeCard = (id: DualCardId): LocalizedDualCardDefinition => {
  const definition = dualCardById[id]
  const message = localeMessages['zh-CN'].cards[id]
  return {
    ...definition,
    ...message,
    name: message.name,
    symbol: message.shortLabel,
    description: message.rulesText,
    category: definition.defaultCategory,
  }
}

export const dualRoleById = Object.fromEntries(
  Object.keys(dualCardById).map((id) => [id, localizeCard(id as DualCardId)]),
) as Record<DualCardId, LocalizedDualCardDefinition>

const groupMessageKeys = {
  wolf: { name: 'groupWolfName', description: 'groupWolfDescription' },
  god: { name: 'groupGodName', description: 'groupGodDescription' },
  civilian: { name: 'groupCivilianName', description: 'groupCivilianDescription' },
} as const

export const dualRoleGroups = dualRoleGroupDefinitions.map((group) => ({
  ...group,
  name: localeMessages['zh-CN'].ui[groupMessageKeys[group.id].name],
  description: localeMessages['zh-CN'].ui[groupMessageKeys[group.id].description],
}))
