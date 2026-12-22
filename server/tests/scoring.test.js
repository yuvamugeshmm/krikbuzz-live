const {
  formatOvers,
  calculateRunRate,
  applyDeliveryToMatch,
} = require('../src/services/scoringService');

function makeMatchState(overrides = {}) {
  return {
    teamA: 'Mumbai Mavericks',
    teamB: 'Chennai Chargers',
    battingTeam: 'Mumbai Mavericks',
    bowlingTeam: 'Chennai Chargers',
    innings: 1,
    totalOvers: 5,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    target: null,
    firstInningsScore: null,
    status: 'live',
    lastResult: null,
    loopNumber: 1,
    currentStriker: 'Batter 1',
    currentNonStriker: 'Batter 2',
    currentBowler: 'Bowler 1',
    nextBatterIndex: 2,
    bowlerIndex: 0,
    ...overrides,
  };
}

const mockSquads = {
  batters: {
    'Mumbai Mavericks': ['M1', 'M2', 'M3', 'M4'],
    'Chennai Chargers': ['C1', 'C2', 'C3', 'C4'],
  },
  bowlers: {
    'Mumbai Mavericks': ['MB1', 'MB2'],
    'Chennai Chargers': ['CB1', 'CB2'],
  },
};

describe('Cricket Scoring Service (Unit Tests)', () => {
  test('formatOvers calculates overs strictly from legal balls', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(3)).toBe('0.3');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(9)).toBe('1.3');
    expect(formatOvers(12)).toBe('2.0');
  });

  test('calculateRunRate uses decimal overs accurately', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(15, 9)).toBe(10); // 9 balls = 1.5 overs -> 15 / 1.5 = 10.00
    expect(calculateRunRate(20, 18)).toBe(6.67);
  });

  test('wide adds extra run and does NOT increase legal ball count', () => {
    const state = makeMatchState({ totalRuns: 10, legalBalls: 3, overs: '0.3' });
    const res = applyDeliveryToMatch(state, { extraType: 'wide', extras: 1, runs: 5 }, mockSquads);

    expect(res.deliveryScore.isLegal).toBe(false);
    expect(res.deliveryScore.runs).toBe(0);
    expect(res.deliveryScore.extras).toBe(1);
    expect(res.deliveryScore.totalRuns).toBe(1);
    expect(res.scoreAfterBall.legalBalls).toBe(3);
    expect(res.scoreAfterBall.overs).toBe('0.3');
    expect(res.scoreAfterBall.totalRuns).toBe(11);
  });

  test('no-ball includes penalty + batter runs and does NOT increase legal ball count', () => {
    const state = makeMatchState({ totalRuns: 5, legalBalls: 2, overs: '0.2' });
    const res = applyDeliveryToMatch(state, { extraType: 'noball', extras: 1, runs: 4 }, mockSquads);

    expect(res.deliveryScore.isLegal).toBe(false);
    expect(res.deliveryScore.runs).toBe(4);
    expect(res.deliveryScore.extras).toBe(1);
    expect(res.deliveryScore.totalRuns).toBe(5);
    expect(res.scoreAfterBall.legalBalls).toBe(2);
    expect(res.scoreAfterBall.overs).toBe('0.2');
    expect(res.scoreAfterBall.totalRuns).toBe(10);
  });

  test('bye and leg bye increase team runs & legal balls but not batter runs', () => {
    const state = makeMatchState({ totalRuns: 8, legalBalls: 4, overs: '0.4' });

    const byeRes = applyDeliveryToMatch(
      state,
      { extraType: 'bye', extras: 2, runs: 2 },
      mockSquads
    );
    expect(byeRes.deliveryScore.isLegal).toBe(true);
    expect(byeRes.deliveryScore.runs).toBe(0);
    expect(byeRes.deliveryScore.extras).toBe(2);
    expect(byeRes.scoreAfterBall.totalRuns).toBe(10);
    expect(byeRes.scoreAfterBall.legalBalls).toBe(5);
    expect(byeRes.scoreAfterBall.overs).toBe('0.5');

    const legByeRes = applyDeliveryToMatch(
      byeRes.nextMatchState,
      { extraType: 'legbye', extras: 1, runs: 3 },
      mockSquads
    );
    expect(legByeRes.deliveryScore.isLegal).toBe(true);
    expect(legByeRes.deliveryScore.runs).toBe(0);
    expect(legByeRes.deliveryScore.extras).toBe(1);
    expect(legByeRes.scoreAfterBall.totalRuns).toBe(11);
    expect(legByeRes.scoreAfterBall.legalBalls).toBe(6);
    expect(legByeRes.scoreAfterBall.overs).toBe('1.0');
  });

  test('wickets update correctly and transition to innings 2 when all out', () => {
    const state = makeMatchState({ totalRuns: 45, wickets: 9, legalBalls: 11, overs: '1.5' });
    const res = applyDeliveryToMatch(
      state,
      { isWicket: true, wicketType: 'bowled', runs: 0 },
      mockSquads
    );

    expect(res.scoreAfterBall.wickets).toBe(10);
    expect(res.scoreAfterBall.legalBalls).toBe(12);
    expect(res.scoreAfterBall.overs).toBe('2.0');
    expect(res.event).toBe('innings_end');
    expect(res.nextMatchState.innings).toBe(2);
    expect(res.nextMatchState.target).toBe(46);
    expect(res.nextMatchState.battingTeam).toBe('Chennai Chargers');
    expect(res.nextMatchState.bowlingTeam).toBe('Mumbai Mavericks');
    expect(res.nextMatchState.totalRuns).toBe(0);
    expect(res.nextMatchState.wickets).toBe(0);
    expect(res.nextMatchState.legalBalls).toBe(0);
  });

  test('chasing target in innings 2 ends match and restarts next loop', () => {
    const state = makeMatchState({
      innings: 2,
      battingTeam: 'Chennai Chargers',
      bowlingTeam: 'Mumbai Mavericks',
      totalRuns: 44,
      target: 46,
      firstInningsScore: 45,
      wickets: 3,
      legalBalls: 10,
      loopNumber: 1,
    });

    const res = applyDeliveryToMatch(state, { runs: 4 }, mockSquads);
    expect(res.scoreAfterBall.totalRuns).toBe(48);
    expect(res.scoreAfterBall.status).toBe('completed');
    expect(res.scoreAfterBall.winningTeam).toBe('Chennai Chargers');
    expect(res.scoreAfterBall.resultSummary).toMatch(/Chennai Chargers won by 7 wickets/i);
    expect(res.event).toBe('loop_restart');
    expect(res.nextMatchState.loopNumber).toBe(2);
    expect(res.nextMatchState.innings).toBe(1);
    expect(res.nextMatchState.target).toBeNull();
    expect(res.nextMatchState.totalRuns).toBe(0);
    expect(res.nextMatchState.battingTeam).toBe('Mumbai Mavericks');
    expect(res.nextMatchState.lastWinner).toBe('Chennai Chargers');
  });

  test('tracks striker and non-striker runs & balls accurately with rotation, wide, noball, bye', () => {
    let state = makeMatchState({
      currentStriker: 'M1',
      currentNonStriker: 'M2',
      strikerRuns: 0,
      strikerBalls: 0,
      nonStrikerRuns: 0,
      nonStrikerBalls: 0,
    });

    // Ball 1: M1 hits a 4 -> M1: 4(1)
    let r = applyDeliveryToMatch(state, { runs: 4 }, mockSquads);
    state = { ...state, ...r.nextMatchState };
    expect(state.currentStriker).toBe('M1');
    expect(state.strikerRuns).toBe(4);
    expect(state.strikerBalls).toBe(1);

    // Wide: does NOT count for M1
    r = applyDeliveryToMatch(state, { extraType: 'wide', extras: 1 }, mockSquads);
    state = { ...state, ...r.nextMatchState };
    expect(state.strikerRuns).toBe(4);
    expect(state.strikerBalls).toBe(1);

    // No-ball + 1 run off bat: M1 gets +1 run & +1 ball, then rotates strike with M2!
    r = applyDeliveryToMatch(state, { extraType: 'noball', extras: 1, runs: 1 }, mockSquads);
    state = { ...state, ...r.nextMatchState };
    expect(state.currentStriker).toBe('M2');
    expect(state.strikerRuns).toBe(0);
    expect(state.strikerBalls).toBe(0);
    expect(state.currentNonStriker).toBe('M1');
    expect(state.nonStrikerRuns).toBe(5);
    expect(state.nonStrikerBalls).toBe(2);

    // Bye (1 extra): M2 gets +1 ball, 0 batter runs, rotates back to M1
    r = applyDeliveryToMatch(state, { extraType: 'bye', extras: 1 }, mockSquads);
    state = { ...state, ...r.nextMatchState };
    expect(state.currentStriker).toBe('M1');
    expect(state.strikerRuns).toBe(5);
    expect(state.strikerBalls).toBe(2);
    expect(state.currentNonStriker).toBe('M2');
    expect(state.nonStrikerRuns).toBe(0);
    expect(state.nonStrikerBalls).toBe(1);

    // Wicket: M1 is out, new batter M3 starts at 0(0)
    r = applyDeliveryToMatch(state, { isWicket: true, wicketType: 'caught' }, mockSquads);
    state = { ...state, ...r.nextMatchState };
    expect(state.currentStriker).toBe('M3');
    expect(state.strikerRuns).toBe(0);
    expect(state.strikerBalls).toBe(0);
    expect(state.currentNonStriker).toBe('M2');
    expect(state.nonStrikerRuns).toBe(0);
    expect(state.nonStrikerBalls).toBe(1);
  });
});
