import type { DualCardId } from '@/domain/dualGame'
import type { CardLocaleEntry } from '@/i18n/types'

export const enCards = {
  villager: {
    name: 'Villager',
    shortLabel: 'V',
    summary: 'A civilian-category identity with no active ability.',
    rulesText:
      'Two civilian-category identities form a Gold Baby. Resources and death state still belong to each identity card.',
  },
  wolf: {
    name: 'Werewolf',
    shortLabel: 'W',
    summary: 'Joins the ordinary wolf-team action while active.',
    rulesText:
      'Only active wolf identities wake with the team. A dormant lower card neither acts nor recognizes teammates. May self-explode during speeches: the current card dies and night falls at once.',
  },
  wolf_beauty: {
    name: 'Wolf Beauty',
    shortLabel: 'WB',
    summary: 'Joins the wolf team and charms one player a night, who dies with her.',
    rulesText:
      'After the wolf attack she may charm one player, wolves included. When she dies, that player’s card in play dies too, except when she dies in a knight duel. The match configuration decides whether a hunter or wolf king taken this way may shoot; by default they may not. Charming herself has no effect. Cannot attack herself or self-explode.',
  },
  wolf_king: {
    name: 'Wolf King',
    shortLabel: 'WK',
    summary: 'Joins the wolf team and may shoot after an eligible death.',
    rulesText:
      'The shot resource belongs to this identity. Eligibility uses all death causes and the confirmed match variants.',
  },
  hidden_wolf: {
    name: 'Hidden Wolf',
    shortLabel: 'HW',
    summary: 'Reads as good and gains the night kill after all other wolf identities are out.',
    rulesText:
      'The Hidden Wolf knows the other wolves but does not join their kill. A learned role is identity state and never replaces the real card definition.',
  },
  seer: {
    name: 'Seer',
    shortLabel: 'S',
    summary: 'Inspects the target’s currently locked active identity.',
    rulesText:
      'The target is locked by identity ID. The match variant controls detail; a Hidden Wolf always returns a good camp result.',
  },
  witch: {
    name: 'Witch',
    shortLabel: 'Wi',
    summary: 'Uses antidote and poison on locked identities.',
    rulesText:
      'Each potion belongs to this Witch identity instance; upper and lower identities never share resources.',
  },
  hunter: {
    name: 'Hunter',
    shortLabel: 'H',
    summary: 'May choose to shoot after an eligible death.',
    rulesText:
      'Eligibility uses every death cause for this Hunter identity. An eligible Hunter may still decline to shoot.',
  },
  elder: {
    name: 'Silencing Elder',
    shortLabel: 'E',
    summary: 'Selects a player to be silenced the following day.',
    rulesText:
      'This is a civilian-category card and cannot silence the same player on consecutive nights.',
  },
  crow: {
    name: 'Crow',
    shortLabel: 'C',
    summary: 'Marks a player at night to affect the next vote.',
    rulesText:
      'Each night, curses one player to add one vote against them in the next daytime exile. The same player cannot be cursed on consecutive nights.',
  },
  gravedigger: {
    name: 'Gravedigger',
    shortLabel: 'G',
    summary: 'Learns information about the identity exiled on the previous day.',
    rulesText: 'Its information step starts on night two and records the exact exiled identity.',
  },
  sequence_prince: {
    name: 'Sequence Prince',
    shortLabel: 'SP',
    summary: 'Once per match, rewinds the first daytime exile vote.',
    rulesText:
      'After the first exile vote, may reveal to return to the moment before that vote, speak once more, and hold a new vote.',
  },
  bomb: {
    name: 'Bomb',
    shortLabel: 'B',
    summary: 'After exile, kills every player who voted for it when the next day begins.',
    rulesText:
      'The explosion hits each voter’s currently active daytime identity as one simultaneous-death group. Gun eligibility is a match option.',
  },
  idiot: {
    name: 'Idiot',
    shortLabel: 'I',
    summary: 'May reveal to cancel its exile, then loses the right to vote.',
    rulesText:
      'After revealing, may still speak but cannot vote. Death from a wolf attack, poison, shot, or another non-exile cause cannot be prevented.',
  },
  old_rogue: {
    name: 'Old Rogue',
    shortLabel: 'OR',
    summary: 'Ignores Wolf Beauty charm and delays poison or shot death.',
    rulesText:
      'Immune to Wolf Beauty charm. Poison and shots apply poisoned or wounded state; death occurs after the following day’s speech.',
  },
} satisfies Record<DualCardId, CardLocaleEntry>
