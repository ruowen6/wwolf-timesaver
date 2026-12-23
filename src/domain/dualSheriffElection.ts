import type { DualBallot, DualVoteCandidate, DualVoteCount } from '@/domain/dualVoting'

export type DualSheriffElectionStage = 'signup' | 'speeches' | 'vote' | 'result'

export type DualSheriffElectedReason = 'most-votes' | 'unopposed'
export type DualSheriffLostReason =
  | 'nobody-ran'
  | 'nobody-can-vote'
  | 'no-voters-left'
  | 'all-abstained'
  | 'tied-again'
  | 'badge-swallowed'

/** This many different wolves self-exploding during the election destroy the badge. */
export const explosionsThatSwallowBadge = 2

export type DualSheriffFinalOutcome =
  | { decision: 'elected'; reason: DualSheriffElectedReason; seat: number; identityId: string }
  | { decision: 'lost'; reason: DualSheriffLostReason }
export type DualSheriffOutcome = DualSheriffFinalOutcome | { decision: 'pk'; seats: number[] }

/**
 * The election as recorded so far. It holds everything needed to pick up at the same stage after
 * a self-explosion has put a night in between.
 */
export interface DualSheriffElection {
  stage: DualSheriffElectionStage
  /** Everyone who ran at the start. They have no first-round vote, even after withdrawing. */
  enrolledSeats: number[]
  withdrawnSeats: number[]
  /**
   * Seats that self-exploded during the election. For the rest of it they cannot run, vote or
   * explode again, even though their lower card already acts at night.
   */
  explodedSeats: number[]
  /** The tied seats on the PK stage; empty during the first round. */
  pkSeats: number[]
  /** The ballots of the current round as entered, kept so that going back does not lose them. */
  ballots: DualBallot[]
  /** Set once the current round has been counted. */
  voteCount: DualVoteCount | null
  /** What the moderator announces at the `result` stage. */
  outcome: DualSheriffOutcome | null
}

export const createSheriffElection = (): DualSheriffElection => ({
  stage: 'signup',
  enrolledSeats: [],
  withdrawnSeats: [],
  explodedSeats: [],
  pkSeats: [],
  ballots: [],
  voteCount: null,
  outcome: null,
})

/** The outcome when no vote is needed or possible; `null` means the players have to vote. */
export const outcomeWithoutVote = (
  candidates: DualVoteCandidate[],
  voterSeats: number[],
  everyoneRan: boolean,
): DualSheriffFinalOutcome | null => {
  const [first, ...others] = candidates
  if (!first) return { decision: 'lost', reason: 'nobody-ran' }
  if (!others.length) return { decision: 'elected', reason: 'unopposed', ...first }
  if (voterSeats.length) return null
  return { decision: 'lost', reason: everyoneRan ? 'nobody-can-vote' : 'no-voters-left' }
}

export const outcomeOfVote = (count: DualVoteCount): DualSheriffOutcome => {
  const winner = count.totals[0]
  if (!winner) return { decision: 'lost', reason: 'all-abstained' }
  if (count.leadingSeats.length === 1) {
    return {
      decision: 'elected',
      reason: 'most-votes',
      seat: winner.targetSeat,
      identityId: winner.targetIdentityId,
    }
  }
  return count.stage === 'pk'
    ? { decision: 'lost', reason: 'tied-again' }
    : { decision: 'pk', seats: [...count.leadingSeats] }
}
