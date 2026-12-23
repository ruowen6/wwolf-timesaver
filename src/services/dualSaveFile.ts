import { dualCardIds, dualGameSteps } from '@/domain/dualGame'
import type { DualGameResult, DualMatchVariants } from '@/domain/dualGame'
import type { DualGameEvent } from '@/domain/dualEvents'
import { createSheriffElection } from '@/domain/dualSheriffElection'
import type { DualSheriffElectionStage } from '@/domain/dualSheriffElection'
import { localeMessages } from '@/i18n'
import type { DualGameState, DualSnapshot } from '@/stores/dualGame'

export const dualSaveKey = 'wwolf-timesaver:dual-game'
/** Raise this whenever saved games of the previous shape can no longer be resumed correctly. */
export const dualSaveVersion = 4
/** Undo steps kept when the browser refuses to store the full history. */
const trimmedHistoryLength = 20

export type DualSaveProblem = 'damaged' | 'incompatible'
export type DualSaveReadResult =
  | { status: 'empty' }
  | { status: DualSaveProblem }
  | { status: 'ok'; savedAt: string; state: DualGameState }
export type DualSaveWriteResult = 'saved' | 'trimmed' | 'failed'

type Packed<State extends { events: DualGameEvent[]; result: DualGameResult | null }> = Omit<
  State,
  'events' | 'result'
> & {
  events: number[]
  result: (Omit<DualGameResult, 'events'> & { events: number[] }) | null
}
type PackedState = Packed<Omit<DualGameState, 'history'>> & { history: Packed<DualSnapshot>[] }

// Snapshot events never change after they are taken, so their JSON only has to be built once.
const snapshotEventJson = new WeakMap<DualGameEvent, string>()

/**
 * Every undo step holds a full copy of the event list. Storing each distinct event once and
 * referring to it by index keeps a long game well within the browser's storage limit.
 */
export const serializeDualSave = (
  state: DualGameState,
  savedAt: string,
  historyLimit = Infinity,
): string => {
  const indexByJson = new Map<string, number>()
  const indexOf = (json: string) => {
    const known = indexByJson.get(json)
    if (known !== undefined) return known
    indexByJson.set(json, indexByJson.size)
    return indexByJson.size - 1
  }
  const pack = <State extends { events: DualGameEvent[]; result: DualGameResult | null }>(
    value: State,
    toJson: (event: DualGameEvent) => string,
  ): Packed<State> => {
    const eventIndexes = (events: DualGameEvent[]) => events.map((event) => indexOf(toJson(event)))
    return {
      ...value,
      events: eventIndexes(value.events),
      result: value.result
        ? { ...value.result, events: eventIndexes(value.result.events) }
        : null,
    }
  }
  const snapshotJson = (event: DualGameEvent) => {
    const json = snapshotEventJson.get(event) ?? JSON.stringify(event)
    snapshotEventJson.set(event, json)
    return json
  }

  const { history, ...current } = state
  const packed: PackedState = {
    ...pack(current, (event) => JSON.stringify(event)),
    history: history
      .slice(Math.max(0, history.length - historyLimit))
      .map((snapshot) => pack(snapshot, snapshotJson)),
  }
  const stateJson = JSON.stringify(packed)
  return `{"version":${dualSaveVersion},"savedAt":${JSON.stringify(savedAt)},"events":[${[...indexByJson.keys()].join(',')}],"state":${stateJson}}`
}

type UnknownRecord = Record<string, unknown>

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

class SaveProblemError extends Error {
  constructor(readonly problem: DualSaveProblem) {
    super(problem)
  }
}
const requireValid = (valid: boolean) => {
  if (!valid) throw new SaveProblemError('damaged')
}

/** `null` in the template marks an optional value, which the callers below check themselves. */
const requireShape = (template: object, value: unknown): UnknownRecord => {
  if (!isRecord(value)) throw new SaveProblemError('damaged')
  for (const [key, expected] of Object.entries(template)) {
    if (!(key in value)) throw new SaveProblemError('incompatible')
    const actual = value[key]
    if (expected === null) continue
    if (Array.isArray(expected)) requireValid(Array.isArray(actual))
    else if (isRecord(expected)) requireValid(isRecord(actual))
    else requireValid(typeof actual === typeof expected)
  }
  return value
}

const cardIds = new Set<unknown>(dualCardIds)
const steps = new Set<unknown>(dualGameSteps)
const eventTypes = new Set<unknown>(Object.keys(localeMessages['zh-CN'].events))
const isIdentityKey = (value: unknown) =>
  typeof value === 'string' && /^(1:god|\d+:(upper|lower))$/.test(value)
const isCardOrEmpty = (value: unknown) => value === null || cardIds.has(value)

const sheriffStages = new Set<unknown>([
  'signup',
  'speeches',
  'vote',
  'result',
] satisfies DualSheriffElectionStage[])

const settlementWindowLists = [
  'effects',
  'pendingDeaths',
  'deathGroups',
  'victoryCandidates',
  'committedIdentityKeys',
  'closedIdentityKeys',
]

const isSettlementWindow = (value: unknown) =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  settlementWindowLists.every((key) => Array.isArray(value[key]))

const requireSnapshot = (template: DualSnapshot, value: unknown, participantCount: number) => {
  const snapshot = requireShape(template, value)
  requireValid(steps.has(snapshot.step))
  requireValid(isCardOrEmpty(snapshot.moderatorRole))
  const assignments = snapshot.assignments as UnknownRecord
  requireValid(Object.keys(assignments).length === participantCount - 1)
  for (let seat = 2; seat <= participantCount; seat += 1) {
    const assignment = assignments[seat]
    requireValid(
      isRecord(assignment) && isCardOrEmpty(assignment.upper) && isCardOrEmpty(assignment.lower),
    )
  }
  requireShape(template.selections, snapshot.selections)
  for (const key of [
    'deadIdentityKeys',
    'deferredDeathSkillIdentityKeys',
    'processedDeathSkillIdentityKeys',
  ]) {
    requireValid((snapshot[key] as unknown[]).every(isIdentityKey))
  }
  const window = snapshot.settlementWindow
  requireValid(window === null || isSettlementWindow(window))
  requireValid(
    (snapshot.suspendedNights as unknown[]).every(
      (night) =>
        isRecord(night) && typeof night.round === 'number' && isSettlementWindow(night.window),
    ),
  )
  const hint = snapshot.knifeHint
  requireValid(
    hint === null ||
      (isRecord(hint) && typeof hint.seat === 'number' && typeof hint.round === 'number'),
  )
  const vote = snapshot.dayVoteRecord
  requireValid(vote === null || (isRecord(vote) && Array.isArray(vote.totals)))
  const election = requireShape(template.sheriffElection, snapshot.sheriffElection)
  requireValid(sheriffStages.has(election.stage))
  requireValid(election.stage !== 'result' || isRecord(election.outcome))
  const count = election.voteCount
  requireValid(count === null || (isRecord(count) && Array.isArray(count.totals)))
  const result = snapshot.result
  requireValid(result === null || (isRecord(result) && isRecord(result.reason)))
}

/** The saved state itself and every undo step in it. */
const savedSnapshots = (state: UnknownRecord) =>
  [state, ...(Array.isArray(state.history) ? (state.history as unknown[]) : [])].filter(isRecord)

const addVariants = (state: UnknownRecord, added: Partial<DualMatchVariants>) => {
  if (isRecord(state.config) && isRecord(state.config.variants)) {
    Object.assign(state.config.variants, added)
  }
}

/**
 * Version 1 only recorded who became sheriff. A match saved during that step starts the new
 * election from the sign-up; one that was already past it keeps its sheriff.
 */
const upgradeFromVersion1 = (state: UnknownRecord, template: DualGameState) => {
  for (const snapshot of savedSnapshots(state)) snapshot.sheriffElection = createSheriffElection()
  const { sheriffElection, sheriffSpeechesWhenAllRun } = template.config.variants
  addVariants(state, { sheriffElection, sheriffSpeechesWhenAllRun })
}

/** Version 2 had no self-explosions, so nothing can be waiting for one. */
const upgradeFromVersion2 = (state: UnknownRecord, template: DualGameState) => {
  for (const snapshot of savedSnapshots(state)) {
    Object.assign(snapshot, { suspendedNights: [], knifeHint: null, carriedSilencedSeats: [] })
    if (isRecord(snapshot.sheriffElection)) snapshot.sheriffElection.explodedSeats = []
  }
  const { laterNightPoisonAllowsShot, silenceCarriesOver } = template.config.variants
  addVariants(state, { laterNightPoisonAllowsShot, silenceCarriesOver })
}

/** Version 3 always allowed charming the same player again and never a shot after a charm death. */
const upgradeFromVersion3 = (state: UnknownRecord, template: DualGameState) => {
  const { wolfBeautyMayRepeatCharm, charmDeathAllowsShot } = template.config.variants
  addVariants(state, { wolfBeautyMayRepeatCharm, charmDeathAllowsShot })
}

/** Reads a saved game. `template` is a fresh initial state that defines the expected shape. */
export const parseDualSave = (json: string, template: DualGameState): DualSaveReadResult => {
  try {
    const file: unknown = JSON.parse(json)
    if (!isRecord(file) || typeof file.version !== 'number') return { status: 'damaged' }
    if (file.version < 1 || file.version > dualSaveVersion) return { status: 'incompatible' }
    if (isRecord(file.state)) {
      if (file.version < 2) upgradeFromVersion1(file.state, template)
      if (file.version < 3) upgradeFromVersion2(file.state, template)
      if (file.version < 4) upgradeFromVersion3(file.state, template)
    }
    requireValid(typeof file.savedAt === 'string' && Array.isArray(file.events))
    const events = file.events as DualGameEvent[]
    requireValid(
      events.every(
        (event) => isRecord(event) && eventTypes.has(event.type) && isRecord(event.payload),
      ),
    )
    const pick = (indexes: unknown) => {
      requireValid(Array.isArray(indexes) && indexes.every((index) => events[index as number]))
      return (indexes as number[]).map((index) => events[index]!)
    }
    const unpack = (value: unknown): UnknownRecord => {
      if (!isRecord(value)) throw new SaveProblemError('damaged')
      return {
        ...value,
        events: pick(value.events),
        result: isRecord(value.result)
          ? { ...value.result, events: pick(value.result.events) }
          : value.result,
      }
    }

    const state = unpack(file.state)
    requireShape(template, state)
    const config = requireShape(template.config, state.config)
    requireShape(template.config.cardCounts, config.cardCounts)
    requireShape(template.config.variants, config.variants)
    const participantCount = config.participantCount as number
    requireValid(state.configConfirmed === true)

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { configConfirmed, config: _config, identityRole, history, ...snapshotTemplate } = template
    requireSnapshot(snapshotTemplate, state, participantCount)
    const snapshots = (state.history as unknown[]).map(unpack)
    for (const snapshot of snapshots) {
      requireSnapshot(snapshotTemplate, snapshot, participantCount)
    }

    return {
      status: 'ok',
      savedAt: file.savedAt as string,
      state: {
        ...state,
        // The live events can still be filled in later, so they must not be shared with history.
        events: JSON.parse(JSON.stringify(state.events)) as DualGameEvent[],
        history: snapshots,
      } as unknown as DualGameState,
    }
  } catch (error) {
    return { status: error instanceof SaveProblemError ? error.problem : 'damaged' }
  }
}

export const readDualSave = (template: DualGameState): DualSaveReadResult => {
  try {
    const json = window.localStorage.getItem(dualSaveKey)
    return json === null ? { status: 'empty' } : parseDualSave(json, template)
  } catch {
    // Storage can be blocked entirely, for example in some private windows.
    return { status: 'empty' }
  }
}

export const writeDualSave = (state: DualGameState, savedAt: string): DualSaveWriteResult => {
  const store = (historyLimit?: number) => {
    try {
      window.localStorage.setItem(dualSaveKey, serializeDualSave(state, savedAt, historyLimit))
      return true
    } catch {
      return false
    }
  }
  if (store()) return 'saved'
  return store(trimmedHistoryLength) || store(0) ? 'trimmed' : 'failed'
}

export const removeDualSave = () => {
  try {
    window.localStorage.removeItem(dualSaveKey)
  } catch {
    // Nothing was stored if storage is blocked.
  }
}
