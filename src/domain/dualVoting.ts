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

export interface DualVoteRecord {
  stage: DualVoteStage
  ballots: DualBallot[]
  /** Targets that received votes, highest first. */
  totals: DualVoteTotal[]
  abstainedSeats: number[]
  leadingSeats: number[]
  outcome: DualVoteOutcome
}

export const sheriffVoteWeight = 1.5
export const crowBonusVotes = 1

/** Counts one exile vote. The crow's bonus counts even when nobody else voted for that seat. */
export const tallyDayVote = ({
  stage,
  ballots,
  candidates,
  sheriffSeat,
  crowMarkedSeat,
}: {
  stage: DualVoteStage
  ballots: DualBallot[]
  candidates: DualVoteCandidate[]
  sheriffSeat: number | null
  crowMarkedSeat: number | null
}): DualVoteRecord => {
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
    outcome:
      leadingSeats.length === 0 ? 'no-votes' : leadingSeats.length === 1 ? 'exile' : 'tie',
  }
}
