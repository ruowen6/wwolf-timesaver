import type { useDualGameStore } from '@/stores/dualGame'

type Game = ReturnType<typeof useDualGameStore>

/** Records a full round of ballots; seats that are not listed abstain. */
export const castVotes = (game: Game, votes: Record<number, number>) =>
  game.submitDayVote(
    game.dayVoteVoterSeats.map((voterSeat) => ({ voterSeat, targetSeat: votes[voterSeat] ?? null })),
  )

/** Votes one seat out and confirms the announced result. */
export const exileByVote = (game: Game, seat: number, voterSeats?: number[]) => {
  const voters = voterSeats ?? game.dayVoteVoterSeats.filter((voter) => voter !== seat).slice(0, 1)
  return (
    castVotes(game, Object.fromEntries(voters.map((voter) => [voter, seat]))) &&
    game.confirmVoteResult()
  )
}

/** Runs an election that needs no vote: one candidate wins unopposed, `null` means nobody runs. */
export const electSheriff = (game: Game, seat: number | null) =>
  game.confirmSheriffSignup(seat === null ? [] : [seat]) && game.confirmSheriffResult()
