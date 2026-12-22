const BALLS_PER_OVER = 6;
const MAX_WICKETS = 10;

/**
 * Formats legal ball count into standard cricket overs notation (e.g. 9 -> "1.3").
 */
function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / BALLS_PER_OVER);
  const ballsInCurrentOver = safeBalls % BALLS_PER_OVER;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

/**
 * Calculates run rate as totalRuns / decimalOvers (rounded to 2 decimal places).
 * Example: 9 legal balls = 1.5 decimal overs.
 */
function calculateRunRate(totalRuns, legalBalls) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  if (safeBalls === 0) return 0;
  const decimalOvers = safeBalls / BALLS_PER_OVER;
  return Number((totalRuns / decimalOvers).toFixed(2));
}

/**
 * Computes the over and ball label for the delivery being bowled right now.
 * Example: when legalBallsBefore = 6, the next delivery is over 1, ball 1 (displayed as 1.1).
 */
function getOverAndBall(legalBallsBefore) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBallsBefore) || 0));
  return {
    overNumber: Math.floor(safeBalls / BALLS_PER_OVER),
    ballNumber: (safeBalls % BALLS_PER_OVER) + 1,
  };
}

/**
 * Normalizes a delivery's cricket scoring fields so illegal deliveries and extras
 * always obey official cricket rules.
 */
function normalizeDelivery(delivery = {}) {
  const extraType = delivery.extraType || null;
  const isWicket = Boolean(delivery.isWicket);
  const wicketType = isWicket ? delivery.wicketType || 'caught' : null;

  let runs = Math.max(0, Math.floor(Number(delivery.runs) || 0));
  let extras = Math.max(0, Math.floor(Number(delivery.extras) || 0));
  let isLegal = true;

  if (extraType === 'wide') {
    isLegal = false;
    runs = 0; // Wides never credit batter runs
    extras = Math.max(1, extras);
  } else if (extraType === 'noball') {
    isLegal = false;
    extras = Math.max(1, extras); // At least 1 extra run for the no-ball penalty
  } else if (extraType === 'bye' || extraType === 'legbye') {
    isLegal = true;
    runs = 0; // Byes & leg byes never credit batter runs
    extras = Math.max(1, extras);
  } else {
    isLegal = true;
    extras = 0;
  }

  const totalRuns = runs + extras;

  return {
    runs,
    extras,
    extraType,
    totalRuns,
    isLegal,
    isWicket,
    wicketType,
  };
}

/**
 * Pure function that applies a single delivery to the current match state.
 * Returns:
 * - deliveryScore: normalized delivery scoring fields
 * - scoreAfterBall: scoreboard snapshot immediately after this ball
 * - nextMatchState: updated match state (rolling to innings 2 or next loop if needed)
 * - event: 'normal' | 'innings_end' | 'loop_restart'
 * - eventMessage: optional milestone commentary string
 */
function applyDeliveryToMatch(matchState, rawDelivery, squads) {
  const maxLegalBalls = Math.max(BALLS_PER_OVER, (matchState.totalOvers || 5) * BALLS_PER_OVER);
  const deliveryScore = normalizeDelivery(rawDelivery);
  const { overNumber, ballNumber } = getOverAndBall(matchState.legalBalls);

  const updatedRuns = matchState.totalRuns + deliveryScore.totalRuns;
  const updatedWickets = Math.min(
    MAX_WICKETS,
    matchState.wickets + (deliveryScore.isWicket ? 1 : 0)
  );
  const updatedLegalBalls =
    matchState.legalBalls + (deliveryScore.isLegal ? 1 : 0);
  const updatedOvers = formatOvers(updatedLegalBalls);
  const updatedRunRate = calculateRunRate(updatedRuns, updatedLegalBalls);

  const scoreAfterBall = {
    battingTeam: matchState.battingTeam,
    bowlingTeam: matchState.bowlingTeam,
    innings: matchState.innings,
    totalRuns: updatedRuns,
    wickets: updatedWickets,
    legalBalls: updatedLegalBalls,
    overs: updatedOvers,
    runRate: updatedRunRate,
    target: matchState.target,
    status: 'live',
    loopNumber: matchState.loopNumber,
  };

  // Update striker runs & balls faced according to official cricket rules.
  // - Wide: does NOT count as a ball faced or batter run.
  // - No-ball: batter gets bat runs (not the penalty extra) + 1 ball faced.
  // - Bye / Leg-bye: 0 batter runs + 1 ball faced.
  // - Normal delivery: batter gets runs + 1 ball faced.
  let strikerRuns = Number(matchState.strikerRuns) || 0;
  let strikerBalls = Number(matchState.strikerBalls) || 0;
  let nonStrikerRuns = Number(matchState.nonStrikerRuns) || 0;
  let nonStrikerBalls = Number(matchState.nonStrikerBalls) || 0;

  if (deliveryScore.extraType !== 'wide') {
    strikerBalls += 1;
    strikerRuns += deliveryScore.runs;
  }

  // Rotate strike & players for the next ball within the same innings
  let currentStriker = matchState.currentStriker;
  let currentNonStriker = matchState.currentNonStriker;
  let currentBowler = matchState.currentBowler;
  let nextBatterIndex = matchState.nextBatterIndex;
  let bowlerIndex = matchState.bowlerIndex;

  const battingSquad = squads?.batters?.[matchState.battingTeam] || squads?.[matchState.battingTeam] || [];
  const bowlingSquad = squads?.bowlers?.[matchState.bowlingTeam] || squads?.[matchState.bowlingTeam] || [];

  if (deliveryScore.isWicket && updatedWickets < MAX_WICKETS && battingSquad.length > 0) {
    currentStriker = battingSquad[nextBatterIndex % battingSquad.length];
    strikerRuns = 0;
    strikerBalls = 0;
    nextBatterIndex += 1;
  }

  // Rotate strike on odd runs scored off the bat or bye/legbye
  const runsForRotation =
    deliveryScore.extraType === 'wide'
      ? Math.max(0, deliveryScore.extras - 1)
      : deliveryScore.extraType === 'noball'
        ? deliveryScore.runs
        : deliveryScore.totalRuns;
  if (runsForRotation % 2 === 1) {
    [currentStriker, currentNonStriker] = [currentNonStriker, currentStriker];
    [strikerRuns, nonStrikerRuns] = [nonStrikerRuns, strikerRuns];
    [strikerBalls, nonStrikerBalls] = [nonStrikerBalls, strikerBalls];
  }

  // End of over rotation
  if (deliveryScore.isLegal && updatedLegalBalls % BALLS_PER_OVER === 0) {
    [currentStriker, currentNonStriker] = [currentNonStriker, currentStriker];
    [strikerRuns, nonStrikerRuns] = [nonStrikerRuns, strikerRuns];
    [strikerBalls, nonStrikerBalls] = [nonStrikerBalls, strikerBalls];
    if (bowlingSquad.length > 0) {
      bowlerIndex = (bowlerIndex + 1) % bowlingSquad.length;
      currentBowler = bowlingSquad[bowlerIndex];
    }
  }

  scoreAfterBall.currentStriker = currentStriker;
  scoreAfterBall.strikerRuns = strikerRuns;
  scoreAfterBall.strikerBalls = strikerBalls;
  scoreAfterBall.currentNonStriker = currentNonStriker;
  scoreAfterBall.nonStrikerRuns = nonStrikerRuns;
  scoreAfterBall.nonStrikerBalls = nonStrikerBalls;
  scoreAfterBall.currentBowler = currentBowler;

  let event = 'normal';
  let eventMessage = null;
  let nextMatchState = {
    battingTeam: matchState.battingTeam,
    bowlingTeam: matchState.bowlingTeam,
    innings: matchState.innings,
    totalRuns: updatedRuns,
    wickets: updatedWickets,
    legalBalls: updatedLegalBalls,
    overs: updatedOvers,
    runRate: updatedRunRate,
    target: matchState.target,
    firstInningsScore: matchState.firstInningsScore,
    status: 'live',
    lastResult: matchState.lastResult || null,
    lastWinner: matchState.lastWinner || null,
    loopNumber: matchState.loopNumber,
    currentStriker,
    currentNonStriker,
    strikerRuns,
    strikerBalls,
    nonStrikerRuns,
    nonStrikerBalls,
    currentBowler,
    nextBatterIndex,
    bowlerIndex,
  };

  const inningsAllOut = updatedWickets >= MAX_WICKETS;
  const oversCompleted = updatedLegalBalls >= maxLegalBalls;

  if (matchState.innings === 1 && (inningsAllOut || oversCompleted)) {
    // Transition to Innings 2 with target = firstInningsScore + 1
    const target = updatedRuns + 1;
    const newBattingTeam = matchState.bowlingTeam;
    const newBowlingTeam = matchState.battingTeam;
    const newBattingSquad =
      squads?.batters?.[newBattingTeam] || squads?.[newBattingTeam] || ['Batter 1', 'Batter 2'];
    const newBowlingSquad =
      squads?.bowlers?.[newBowlingTeam] || squads?.[newBowlingTeam] || ['Bowler 1'];

    event = 'innings_end';
    eventMessage = `End of 1st innings! ${matchState.battingTeam} finished at ${updatedRuns}/${updatedWickets} (${updatedOvers}). Target for ${newBattingTeam}: ${target}.`;
    scoreAfterBall.status = 'innings_break';

    nextMatchState = {
      ...nextMatchState,
      battingTeam: newBattingTeam,
      bowlingTeam: newBowlingTeam,
      innings: 2,
      totalRuns: 0,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: 0,
      target,
      firstInningsScore: updatedRuns,
      status: 'live',
      currentStriker: newBattingSquad[0],
      currentNonStriker: newBattingSquad[1] || newBattingSquad[0],
      strikerRuns: 0,
      strikerBalls: 0,
      nonStrikerRuns: 0,
      nonStrikerBalls: 0,
      currentBowler: newBowlingSquad[0],
      nextBatterIndex: 2,
      bowlerIndex: 0,
    };
  } else if (
    matchState.innings === 2 &&
    (updatedRuns >= matchState.target || inningsAllOut || oversCompleted)
  ) {
    let resultSummary;
    let winningTeam = null;
    if (updatedRuns >= matchState.target) {
      winningTeam = matchState.battingTeam;
      resultSummary = `${matchState.battingTeam} won by ${MAX_WICKETS - updatedWickets} wickets`;
    } else if (updatedRuns === matchState.target - 1) {
      winningTeam = null;
      resultSummary = 'Match tied!';
    } else {
      winningTeam = matchState.bowlingTeam;
      const margin = matchState.target - 1 - updatedRuns;
      resultSummary = `${matchState.bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
    }

    event = 'loop_restart';
    eventMessage = `${resultSummary}! Starting Loop #${matchState.loopNumber + 1}.`;
    scoreAfterBall.status = 'completed';
    scoreAfterBall.winningTeam = winningTeam;
    scoreAfterBall.resultSummary = resultSummary;

    const restartBattingTeam = matchState.teamA || matchState.bowlingTeam;
    const restartBowlingTeam = matchState.teamB || matchState.battingTeam;
    const restartBattingSquad =
      squads?.batters?.[restartBattingTeam] || squads?.[restartBattingTeam] || ['Batter 1', 'Batter 2'];
    const restartBowlingSquad =
      squads?.bowlers?.[restartBowlingTeam] || squads?.[restartBowlingTeam] || ['Bowler 1'];

    nextMatchState = {
      ...nextMatchState,
      battingTeam: restartBattingTeam,
      bowlingTeam: restartBowlingTeam,
      innings: 1,
      totalRuns: 0,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: 0,
      target: null,
      firstInningsScore: null,
      status: 'live',
      lastResult: resultSummary,
      lastWinner: winningTeam,
      loopNumber: matchState.loopNumber + 1,
      currentStriker: restartBattingSquad[0],
      currentNonStriker: restartBattingSquad[1] || restartBattingSquad[0],
      strikerRuns: 0,
      strikerBalls: 0,
      nonStrikerRuns: 0,
      nonStrikerBalls: 0,
      currentBowler: restartBowlingSquad[0],
      nextBatterIndex: 2,
      bowlerIndex: 0,
    };
  }

  return {
    overNumber,
    ballNumber,
    deliveryScore,
    scoreAfterBall,
    nextMatchState,
    event,
    eventMessage,
  };
}

module.exports = {
  BALLS_PER_OVER,
  MAX_WICKETS,
  formatOvers,
  calculateRunRate,
  getOverAndBall,
  normalizeDelivery,
  applyDeliveryToMatch,
};
