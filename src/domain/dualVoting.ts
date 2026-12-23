export type DualVoteStage = 'first' | 'pk'
export type DualVoteOutcome = 'exile' | 'tie' | 'no-votes'

export interface DualBallot {
  voterSeat: number
  /** `null` means the voter abstained. */
  targetSeat: number | null
}

export interface DualVoteCandidate {
  seat: number
  identityId: string
}

export interface DualVoteTotal {
  targetSeat: number
  /** The card that was active when the vote was counted. */
  targetIdentityId: string
  votes: number
  voterSeats: number[]
  /** Set when the sheriff voted for this target. */
  sheriffVoterSeat: number | null
  crowBonus: number
}

/** One counted vote, whether it was for exile or for sheriff. */
export interface DualVoteCount {
  stage: DualVoteStage
  ballots: DualBallot[]
  /** Targets that received votes, highest first. */
  totals: DualVoteTotal[]
  abstainedSeats: number[]
  leadingSeats: number[]
}

export interface DualVoteRecord extends DualVoteCount {
  outcome: DualVoteOutcome
}

export const sheriffVoteWeight = 1.5
export const crowBonusVotes = 1

/** Ballots that still count, in case Super Admin changed a card while votes were entered. */
export const countableBallots = (
  ballots: DualBallot[],
  voterSeats: number[],
  candidateSeats: number[],
) =>
  ballots.filter(
    ({ voterSeat, targetSeat }) =>
      voterSeats.includes(voterSeat) &&
      (targetSeat === null || candidateSeats.includes(targetSeat)),
  )

/** Whether every voter has exactly one ballot, for a valid target or as an abstention. */
export const isCompleteVote = (
  ballots: DualBallot[],
  voterSeats: number[],
  candidateSeats: number[],
) =>
  ballots.length === voterSeats.length &&
  new Set(ballots.map((ballot) => ballot.voterSeat)).size === voterSeats.length &&
  countableBallots(ballots, voterSeats, candidateSeats).length === ballots.length

/** Counts ballots. The crow's bonus counts even when nobody else voted for that seat. */
export const countVotes = ({
  stage,
  ballots,
  candidates,
  sheriffSeat = null,
  crowMarkedSeat = null,
}: {
  stage: DualVoteStage
  ballots: DualBallot[]
  candidates: DualVoteCandidate[]
  sheriffSeat?: number | null
  crowMarkedSeat?: number | null
}): DualVoteCount => {
  const totals = candidates
    .map(({ seat, identityId }): DualVoteTotal => {
      const voterSeats = ballots
        .filter((ballot) => ballot.targetSeat === seat)
        .map((ballot) => ballot.voterSeat)
        .sort((first, second) => first - second)
      const sheriffVoterSeat =
        sheriffSeat !== null && voterSeats.includes(sheriffSeat) ? sheriffSeat : null
      const crowBonus = crowMarkedSeat === seat ? crowBonusVotes : 0
      return {
        targetSeat: seat,
        targetIdentityId: identityId,
        votes:
          voterSeats.length + (sheriffVoterSeat === null ? 0 : sheriffVoteWeight - 1) + crowBonus,
        voterSeats,
        sheriffVoterSeat,
        crowBonus,
      }
    })
    .filter((total) => total.votes > 0)
    .sort((first, second) => second.votes - first.votes || first.targetSeat - second.targetSeat)
  const leadingSeats = totals
    .filter((total) => total.votes === totals[0]?.votes)
    .map((total) => total.targetSeat)

  return {
    stage,
    ballots: ballots.map((ballot) => ({ ...ballot })),
    totals,
    abstainedSeats: ballots
      .filter((ballot) => ballot.targetSeat === null)
      .map((ballot) => ballot.voterSeat)
      .sort((first, second) => first - second),
    leadingSeats,
  }
}

/** Counts one exile vote. Unlike a sheriff election, it always weighs the sheriff and the crow. */
export const tallyDayVote = (vote: Required<Parameters<typeof countVotes>[0]>): DualVoteRecord => {
  const count = countVotes(vote)
  const leaders = count.leadingSeats.length
  return { ...count, outcome: leaders === 0 ? 'no-votes' : leaders === 1 ? 'exile' : 'tie' }
}
