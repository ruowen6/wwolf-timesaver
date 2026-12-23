import type { DualCamp, DualCardResourceId, DualGameResultReason } from '@/domain/dualGame'
import type { DualDeathCause } from '@/domain/dualDeathSkills'

export type DualSettlementPhase = 'night' | 'day' | 'admin'
export type DualSettlementStatus =
  'collecting' | 'resolving' | 'candidate-decision' | 'awaiting-close' | 'closed'

export type DualEffectType =
  | 'wolf-attack'
  | 'antidote'
  | 'poison'
  | 'exile'
  | 'shot'
  | 'bomb'
  | 'charm'
export type DualEffectStatus = 'queued' | 'resolved' | 'prevented' | 'skipped'

export interface DualResourceConsumption {
  identityKey: string
  resource: DualCardResourceId
  amount: number
}

export interface DualEffectIntent {
  id: string
  order: number
  type: DualEffectType
  sourceIdentityKeys: string[]
  targetIdentityKeys: string[]
  resourceConsumptions: DualResourceConsumption[]
  status: DualEffectStatus
  deathGroupId: string | null
  preventedByEffectId: string | null
}

export interface PendingIdentityDeath {
  identityKey: string
  causes: DualDeathCause[]
  firstDeathOrder: number
  deathGroupId: string
  sourceEffectIds: string[]
}

export interface DualDeathGroup {
  id: string
  effectOrder: number
  simultaneous: boolean
  identityKeys: string[]
}

export interface DualVictoryCandidate {
  id: string
  winner: DualCamp | 'draw'
  reason: DualGameResultReason
  effectId: string
  effectOrder: number
  deathGroupId: string
  identityKeys: string[]
  decision: 'pending' | 'continued' | 'accepted' | 'overridden'
}

export interface SettlementWindow {
  id: string
  phase: DualSettlementPhase
  status: DualSettlementStatus
  effects: DualEffectIntent[]
  pendingDeaths: PendingIdentityDeath[]
  deathGroups: DualDeathGroup[]
  victoryCandidates: DualVictoryCandidate[]
  committedIdentityKeys: string[]
  closedIdentityKeys: string[]
}

export interface DualVictoryCandidateDraft {
  winner: DualCamp | 'draw'
  reason: DualGameResultReason
}

export interface SettlementEffectResolution {
  window: SettlementWindow
  effect: DualEffectIntent | null
  transitionedIdentityKeys: string[]
  candidate: DualVictoryCandidate | null
}

export type DualVictoryCandidateDetector = (
  beforePendingIdentityKeys: string[],
  afterPendingIdentityKeys: string[],
  effect: DualEffectIntent,
) => DualVictoryCandidateDraft | null

const deathCauseByEffect: Partial<Record<DualEffectType, DualDeathCause>> = {
  'wolf-attack': 'wolf-attack',
  poison: 'poison',
  exile: 'exile',
  shot: 'shot',
  bomb: 'bomb',
  charm: 'charm',
}

export const cloneSettlementWindow = (window: SettlementWindow): SettlementWindow => ({
  ...window,
  effects: window.effects.map((effect) => ({
    ...effect,
    sourceIdentityKeys: [...effect.sourceIdentityKeys],
    targetIdentityKeys: [...effect.targetIdentityKeys],
    resourceConsumptions: effect.resourceConsumptions.map((resource) => ({ ...resource })),
  })),
  pendingDeaths: window.pendingDeaths.map((death) => ({
    ...death,
    causes: [...death.causes],
    sourceEffectIds: [...death.sourceEffectIds],
  })),
  deathGroups: window.deathGroups.map((group) => ({
    ...group,
    identityKeys: [...group.identityKeys],
  })),
  victoryCandidates: window.victoryCandidates.map((candidate) => ({
    ...candidate,
    reason: { ...candidate.reason },
    identityKeys: [...candidate.identityKeys],
  })),
  committedIdentityKeys: [...window.committedIdentityKeys],
  closedIdentityKeys: [...window.closedIdentityKeys],
})

export const createSettlementWindow = (
  id: string,
  phase: DualSettlementPhase,
): SettlementWindow => ({
  id,
  phase,
  status: 'collecting',
  effects: [],
  pendingDeaths: [],
  deathGroups: [],
  victoryCandidates: [],
  committedIdentityKeys: [],
  closedIdentityKeys: [],
})

export const queueSettlementEffect = (
  window: SettlementWindow,
  effect: Omit<DualEffectIntent, 'order' | 'status' | 'deathGroupId' | 'preventedByEffectId'> & {
    deathGroupId?: string | null
    preventedByEffectId?: string | null
  },
): SettlementWindow => {
  if (window.status !== 'collecting') return window
  const next = cloneSettlementWindow(window)
  const order = next.effects.length + 1
  next.effects.push({
    ...effect,
    order,
    status: 'queued',
    deathGroupId: effect.deathGroupId ?? `${window.id}:death-group:${order}`,
    preventedByEffectId: effect.preventedByEffectId ?? null,
    sourceIdentityKeys: [...effect.sourceIdentityKeys],
    targetIdentityKeys: [...effect.targetIdentityKeys],
    resourceConsumptions: effect.resourceConsumptions.map((resource) => ({ ...resource })),
  })
  return next
}

export const preventSettlementEffect = (
  window: SettlementWindow,
  effectId: string,
  preventedByEffectId: string,
): SettlementWindow => {
  if (window.status !== 'collecting') return window
  const next = cloneSettlementWindow(window)
  const effect = next.effects.find((item) => item.id === effectId && item.status === 'queued')
  if (effect) effect.preventedByEffectId = preventedByEffectId
  return next
}

export const queueFollowUpSettlementEffect = (
  window: SettlementWindow,
  effect: Omit<DualEffectIntent, 'order' | 'status' | 'deathGroupId' | 'preventedByEffectId'>,
): SettlementWindow => {
  if (window.status !== 'awaiting-close') return window
  const next = cloneSettlementWindow(window)
  const order = next.effects.length + 1
  next.effects.push({
    ...effect,
    order,
    status: 'queued',
    deathGroupId: `${window.id}:death-group:${order}`,
    preventedByEffectId: null,
    sourceIdentityKeys: [...effect.sourceIdentityKeys],
    targetIdentityKeys: [...effect.targetIdentityKeys],
    resourceConsumptions: effect.resourceConsumptions.map((resource) => ({ ...resource })),
  })
  next.status = 'resolving'
  return next
}

const pendingKeys = (window: SettlementWindow) =>
  window.pendingDeaths.map((death) => death.identityKey)

export const resolveNextSettlementEffect = (
  window: SettlementWindow,
  detectVictoryCandidate: DualVictoryCandidateDetector,
): SettlementEffectResolution => {
  const next = cloneSettlementWindow(window)
  if (next.status === 'closed' || next.status === 'candidate-decision') {
    return { window: next, effect: null, transitionedIdentityKeys: [], candidate: null }
  }

  next.status = 'resolving'
  const effect = next.effects.find((item) => item.status === 'queued')
  if (!effect) {
    next.status = 'awaiting-close'
    return { window: next, effect: null, transitionedIdentityKeys: [], candidate: null }
  }

  if (effect.preventedByEffectId) {
    effect.status = 'prevented'
    if (!next.effects.some((item) => item.status === 'queued')) next.status = 'awaiting-close'
    return { window: next, effect, transitionedIdentityKeys: [], candidate: null }
  }

  effect.status = 'resolved'
  const cause = deathCauseByEffect[effect.type]
  if (!cause) {
    if (!next.effects.some((item) => item.status === 'queued')) next.status = 'awaiting-close'
    return { window: next, effect, transitionedIdentityKeys: [], candidate: null }
  }

  const before = pendingKeys(next)
  const transitionedIdentityKeys: string[] = []
  for (const identityKey of effect.targetIdentityKeys) {
    const existing = next.pendingDeaths.find((death) => death.identityKey === identityKey)
    if (existing) {
      if (!existing.causes.includes(cause)) existing.causes.push(cause)
      if (!existing.sourceEffectIds.includes(effect.id)) existing.sourceEffectIds.push(effect.id)
      continue
    }

    transitionedIdentityKeys.push(identityKey)
    next.pendingDeaths.push({
      identityKey,
      causes: [cause],
      firstDeathOrder: effect.order,
      deathGroupId: effect.deathGroupId!,
      sourceEffectIds: [effect.id],
    })
  }

  if (transitionedIdentityKeys.length > 0) {
    const existingGroup = next.deathGroups.find((group) => group.id === effect.deathGroupId)
    if (existingGroup) {
      existingGroup.identityKeys.push(
        ...transitionedIdentityKeys.filter((key) => !existingGroup.identityKeys.includes(key)),
      )
    } else {
      next.deathGroups.push({
        id: effect.deathGroupId!,
        effectOrder: effect.order,
        simultaneous: transitionedIdentityKeys.length > 1,
        identityKeys: [...transitionedIdentityKeys],
      })
    }
  }

  const after = pendingKeys(next)
  const candidateDraft =
    transitionedIdentityKeys.length > 0 ? detectVictoryCandidate(before, after, effect) : null
  let candidate: DualVictoryCandidate | null = null
  if (candidateDraft) {
    candidate = {
      id: `${window.id}:candidate:${next.victoryCandidates.length + 1}`,
      ...candidateDraft,
      effectId: effect.id,
      effectOrder: effect.order,
      deathGroupId: effect.deathGroupId!,
      identityKeys: [...transitionedIdentityKeys],
      decision: 'pending',
    }
    next.victoryCandidates.push(candidate)
    next.status = 'candidate-decision'
  } else if (!next.effects.some((item) => item.status === 'queued')) {
    next.status = 'awaiting-close'
  }

  return { window: next, effect: { ...effect }, transitionedIdentityKeys, candidate }
}

export const continueSettlementAfterCandidate = (window: SettlementWindow): SettlementWindow => {
  if (window.status !== 'candidate-decision') return window
  const next = cloneSettlementWindow(window)
  const candidate = [...next.victoryCandidates]
    .reverse()
    .find((item) => item.decision === 'pending')
  if (candidate) candidate.decision = 'continued'
  next.status = 'resolving'
  return next
}

const stopSettlementWindow = (
  window: SettlementWindow,
  decision: 'accepted' | 'overridden',
): SettlementWindow => {
  const next = cloneSettlementWindow(window)
  const candidate = [...next.victoryCandidates]
    .reverse()
    .find((item) => item.decision === 'pending')
  if (candidate) candidate.decision = decision
  next.effects.forEach((effect) => {
    if (effect.status === 'queued') effect.status = 'skipped'
  })
  next.closedIdentityKeys = pendingKeys(next)
  next.status = 'closed'
  return next
}

export const acceptSettlementCandidate = (window: SettlementWindow): SettlementWindow =>
  window.status === 'candidate-decision' ? stopSettlementWindow(window, 'accepted') : window

/** Stops an open window because the moderator ended the match with a different outcome. */
export const terminateSettlementWindow = (window: SettlementWindow): SettlementWindow =>
  window.status === 'closed' ? window : stopSettlementWindow(window, 'overridden')

export const closeSettlementWindow = (window: SettlementWindow): SettlementWindow => {
  if (window.status !== 'awaiting-close') return window
  const next = cloneSettlementWindow(window)
  next.closedIdentityKeys = pendingKeys(next)
  next.status = 'closed'
  return next
}

export const currentVictoryCandidate = (
  window: SettlementWindow | null,
): DualVictoryCandidate | null =>
  window
    ? ([...window.victoryCandidates]
        .reverse()
        .find((candidate) => candidate.decision === 'pending') ?? null)
    : null
