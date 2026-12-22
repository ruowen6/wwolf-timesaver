import elder from '@/assets/roles/elder.svg'
import hunter from '@/assets/roles/hunter.svg'
import seer from '@/assets/roles/seer.svg'
import villager from '@/assets/roles/villager.svg'
import witch from '@/assets/roles/witch.svg'
import wolfBeauty from '@/assets/roles/wolf-beauty.svg'
import wolfKing from '@/assets/roles/wolf-king.svg'
import wolf from '@/assets/roles/wolf.svg'
import type { DualRoleId } from '@/domain/dualGame'

export const roleArtworkById: Record<DualRoleId, string> = {
  wolf,
  wolf_beauty: wolfBeauty,
  wolf_king: wolfKing,
  hidden_wolf: wolf,
  seer,
  witch,
  hunter,
  elder,
  crow: elder,
  gravedigger: elder,
  sequence_prince: villager,
  bomb: villager,
  idiot: villager,
  old_rogue: villager,
  villager,
}
