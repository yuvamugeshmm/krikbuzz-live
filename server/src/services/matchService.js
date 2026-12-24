const Match = require('../models/Match');
const Ball = require('../models/Ball');
const Counter = require('../models/Counter');
const AppError = require('../utils/AppError');
const config = require('../config/env');
const { applyDeliveryToMatch } = require('./scoringService');

const DEMO_MATCH_ID = 'demo';

const DEMO_TEAMS = {
  teamA: 'Mumbai Mavericks',
  teamB: 'Chennai Chargers',
  name: 'Krikbuzz Premier Demo',
};

const SQUADS = {
  [DEMO_TEAMS.teamA]: [
    'R. Sharma',
    'I. Kishan',
    'S. Yadav',
    'T. Varma',
    'H. Pandya',
    'T. David',
    'N. Wadhera',
    'P. Chawla',
    'J. Bumrah',
    'A. Madhwal',
    'G. Coetzee',
  ],
  [DEMO_TEAMS.teamB]: [
    'R. Gaikwad',
    'D. Conway',
    'A. Rahane',
    'D. Mitchell',
    'S. Dube',
    'R. Jadeja',
    'M. Dhoni',
    'D. Chahar',
    'S. Thakur',
    'M. Theekshana',
    'M. Pathirana',
  ],
};

const BOWLERS = {
  [DEMO_TEAMS.teamA]: ['J. Bumrah', 'G. Coetzee', 'H. Pandya', 'A. Madhwal', 'P. Chawla'],
  [DEMO_TEAMS.teamB]: ['D. Chahar', 'S. Thakur', 'R. Jadeja', 'M. Theekshana', 'M. Pathirana'],
};

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'run out', 'stumped'];

// Per-match async queue ensures auto-sim ticks and manual admin triggers never race.
const matchQueues = new Map();

// Optional listener hooks set by wsHub, predictionService, and commentaryService.
let onBallPersisted = null;
let onOverCompleted = null;
let onCommentaryTrigger = null;

function setBallBroadcastHandler(handler) {
  onBallPersisted = typeof handler === 'function' ? handler : null;
}

function setOverCompletedHandler(handler) {
  onOverCompleted = typeof handler === 'function' ? handler : null;
}

function setCommentaryTriggerHandler(handler) {
  onCommentaryTrigger = typeof handler === 'function' ? handler : null;
}

function getCounterKey(matchId) {
  return `ball_seq:${matchId}`;
}

function enqueueForMatch(matchId, task) {
  const previous = matchQueues.get(matchId) || Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  matchQueues.set(matchId, next);
  return next;
}

function formatMatch(doc) {
  if (!doc) return null;
  return {
    matchId: doc.matchId,
    name: doc.name,
    teamA: doc.teamA,
    teamB: doc.teamB,
    battingTeam: doc.battingTeam,
    bowlingTeam: doc.bowlingTeam,
    innings: doc.innings,
    totalOvers: doc.totalOvers,
    totalRuns: doc.totalRuns,
    wickets: doc.wickets,
    legalBalls: doc.legalBalls,
    overs: doc.overs,
    runRate: doc.runRate,
    target: doc.target,
    firstInningsScore: doc.firstInningsScore,
    status: doc.status,
    lastResult: doc.lastResult,
    lastWinner: doc.lastWinner || null,
    loopNumber: doc.loopNumber,
    lastSeq: doc.lastSeq,
    currentStriker: doc.currentStriker,
    currentNonStriker: doc.currentNonStriker,
    strikerRuns: Number(doc.strikerRuns) || 0,
    strikerBalls: Number(doc.strikerBalls) || 0,
    nonStrikerRuns: Number(doc.nonStrikerRuns) || 0,
    nonStrikerBalls: Number(doc.nonStrikerBalls) || 0,
    currentBowler: doc.currentBowler,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function formatBall(doc) {
  if (!doc) return null;
  return {
    matchId: doc.matchId,
    innings: doc.innings,
    seq: doc.seq,
    loopNumber: doc.loopNumber,
    overNumber: doc.overNumber,
    ballNumber: doc.ballNumber,
    batter: doc.batter,
    bowler: doc.bowler,
    runs: doc.runs,
    extras: doc.extras,
    extraType: doc.extraType,
    totalRuns: doc.totalRuns,
    isLegal: doc.isLegal,
    isWicket: doc.isWicket,
    wicketType: doc.wicketType,
    commentary: doc.commentary,
    commentarySource: doc.commentarySource || 'initial',
    scoreAfter: doc.scoreAfter,
    timestamp: doc.timestamp,
  };
}

/**
 * Ensures the permanent `demo` match exists and synchronizes the atomic sequence
 * counter with the highest stored delivery so sequence numbers never reset or collide.
 */
async function ensureDemoMatch() {
  let match = await Match.findOne({ matchId: DEMO_MATCH_ID });

  if (!match) {
    match = await Match.findOneAndUpdate(
      { matchId: DEMO_MATCH_ID },
      {
        $setOnInsert: {
          matchId: DEMO_MATCH_ID,
          name: DEMO_TEAMS.name,
          teamA: DEMO_TEAMS.teamA,
          teamB: DEMO_TEAMS.teamB,
          battingTeam: DEMO_TEAMS.teamA,
          bowlingTeam: DEMO_TEAMS.teamB,
          innings: 1,
          totalOvers: config.demoMatchOvers || 5,
          totalRuns: 0,
          wickets: 0,
          legalBalls: 0,
          overs: '0.0',
          runRate: 0,
          target: null,
          firstInningsScore: null,
          status: 'live',
          loopNumber: 1,
          lastSeq: 0,
          currentStriker: SQUADS[DEMO_TEAMS.teamA][0],
          currentNonStriker: SQUADS[DEMO_TEAMS.teamA][1],
          strikerRuns: 0,
          strikerBalls: 0,
          nonStrikerRuns: 0,
          nonStrikerBalls: 0,
          currentBowler: BOWLERS[DEMO_TEAMS.teamB][0],
          nextBatterIndex: 2,
          bowlerIndex: 0,
        },
      },
      { new: true, upsert: true }
    );
  }

  // Sync atomic counter with the highest ball seq stored in MongoDB.
  const latestBall = await Ball.findOne({ matchId: DEMO_MATCH_ID })
    .sort({ seq: -1 })
    .select('seq')
    .lean();

  const maxKnownSeq = Math.max(match.lastSeq || 0, latestBall?.seq || 0);
  await Counter.ensureAtLeast(getCounterKey(DEMO_MATCH_ID), maxKnownSeq);

  if (match.lastSeq < maxKnownSeq) {
    match.lastSeq = maxKnownSeq;
    await match.save();
  }

  // Backfill striker/non-striker runs & balls for an existing innings started before this feature.
  const needsBatterBackfill =
    match.legalBalls > 0 &&
    (match.strikerBalls === undefined ||
      match.nonStrikerBalls === undefined ||
      (match.strikerBalls === 0 && match.nonStrikerBalls === 0));

  if (needsBatterBackfill) {
    const inningsBalls = await Ball.find({
      matchId: DEMO_MATCH_ID,
      loopNumber: match.loopNumber,
      innings: match.innings,
    })
      .sort({ seq: 1 })
      .lean();

    const statsByBatter = new Map();
    for (const b of inningsBalls) {
      const prev = statsByBatter.get(b.batter) || { runs: 0, balls: 0 };
      if (b.extraType !== 'wide') {
        prev.balls += 1;
        prev.runs += Number(b.runs) || 0;
      }
      statsByBatter.set(b.batter, prev);
    }

    const strikerStat = statsByBatter.get(match.currentStriker) || { runs: 0, balls: 0 };
    const nonStrikerStat = statsByBatter.get(match.currentNonStriker) || { runs: 0, balls: 0 };
    match.strikerRuns = strikerStat.runs;
    match.strikerBalls = strikerStat.balls;
    match.nonStrikerRuns = nonStrikerStat.runs;
    match.nonStrikerBalls = nonStrikerStat.balls;
    await match.save();
  }

  return formatMatch(match);
}

/**
 * Generates a realistic weighted cricket delivery event with natural commentary.
 */
function pickRandomEvent() {
  const roll = Math.random() * 100;
  if (roll < 26) return { type: 'dot', runs: 0, extras: 0, extraType: null, isWicket: false };
  if (roll < 56) return { type: 'single', runs: 1, extras: 0, extraType: null, isWicket: false };
  if (roll < 68) return { type: 'double', runs: 2, extras: 0, extraType: null, isWicket: false };
  if (roll < 71) return { type: 'triple', runs: 3, extras: 0, extraType: null, isWicket: false };
  if (roll < 82) return { type: 'four', runs: 4, extras: 0, extraType: null, isWicket: false };
  if (roll < 87) return { type: 'six', runs: 6, extras: 0, extraType: null, isWicket: false };
  if (roll < 92) {
    const wicketType = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)];
    return { type: 'wicket', runs: 0, extras: 0, extraType: null, isWicket: true, wicketType };
  }
  if (roll < 95) return { type: 'wide', runs: 0, extras: 1, extraType: 'wide', isWicket: false };
  if (roll < 97) {
    const bonusRuns = Math.random() < 0.35 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return { type: 'noball', runs: bonusRuns, extras: 1, extraType: 'noball', isWicket: false };
  }
  if (roll < 98.5) return { type: 'bye', runs: 0, extras: 1, extraType: 'bye', isWicket: false };
  return { type: 'legbye', runs: 0, extras: 1, extraType: 'legbye', isWicket: false };
}

function buildCommentary(batter, bowler, normalized) {
  if (normalized.isWicket) {
    return `WICKET! ${batter} is out (${normalized.wicketType}) off ${bowler}!`;
  }
  if (normalized.extraType === 'wide') {
    return `Wide ball from ${bowler}. Extra run added to the total.`;
  }
  if (normalized.extraType === 'noball') {
    return normalized.runs > 0
      ? `NO BALL! ${batter} punches ${normalized.runs} run${normalized.runs === 1 ? '' : 's'} off ${bowler}. Free hit coming up.`
      : `NO BALL from ${bowler}! Overstepped the crease — 1 extra run.`;
  }
  if (normalized.extraType === 'bye') {
    return `${normalized.extras} bye${normalized.extras === 1 ? '' : 's'}! Beats bat and keeper from ${bowler}.`;
  }
  if (normalized.extraType === 'legbye') {
    return `${normalized.extras} leg bye${normalized.extras === 1 ? '' : 's'}! Clips ${batter}'s pad and they sneak through.`;
  }
  if (normalized.runs === 6) {
    return `SIX! ${batter} launches ${bowler} high over the boundary rope!`;
  }
  if (normalized.runs === 4) {
    return `FOUR! Cracking shot by ${batter} off ${bowler} into the gap!`;
  }
  if (normalized.runs === 3) {
    return `Great running! ${batter} pushes ${bowler} deep and picks up 3.`;
  }
  if (normalized.runs === 2) {
    return `Nicely worked by ${batter} off ${bowler} for a couple.`;
  }
  if (normalized.runs === 1) {
    return `${batter} taps ${bowler} into space for a quick single.`;
  }
  return `Dot ball. Tight delivery from ${bowler}, defended solidly by ${batter}.`;
}

/**
 * Generates, persists (atomic seq FIRST), updates match state, and broadcasts one ball.
 */
async function simulateNextBall(matchId = DEMO_MATCH_ID, forcedDelivery = null) {
  return enqueueForMatch(matchId, async () => {
    const match = await Match.findOne({ matchId });
    if (!match) {
      throw new AppError(`Match "${matchId}" not found.`, 404);
    }

    const batter = match.currentStriker;
    const bowler = match.currentBowler;
    const rawDelivery = forcedDelivery || pickRandomEvent();

    const outcome = applyDeliveryToMatch(match, rawDelivery, {
      batters: SQUADS,
      bowlers: BOWLERS,
    });
    const {
      overNumber,
      ballNumber,
      deliveryScore,
      scoreAfterBall,
      nextMatchState,
      eventMessage,
    } = outcome;

    const baseCommentary =
      rawDelivery.commentary || buildCommentary(batter, bowler, deliveryScore);
    const fullCommentary = eventMessage ? `${baseCommentary} ${eventMessage}` : baseCommentary;

    // 1. Allocate unique, monotonically increasing sequence number atomically.
    const seq = await Counter.getNextSeq(getCounterKey(matchId));

    // 2. Store delivery permanently in MongoDB BEFORE broadcasting.
    const savedBall = await Ball.create({
      matchId,
      innings: match.innings,
      seq,
      loopNumber: match.loopNumber,
      overNumber,
      ballNumber,
      batter,
      bowler,
      runs: deliveryScore.runs,
      extras: deliveryScore.extras,
      extraType: deliveryScore.extraType,
      totalRuns: deliveryScore.totalRuns,
      isLegal: deliveryScore.isLegal,
      isWicket: deliveryScore.isWicket,
      wicketType: deliveryScore.wicketType,
      commentary: fullCommentary,
      scoreAfter: scoreAfterBall,
      timestamp: new Date(),
    });

    // Capture pre-transition identifiers so prediction scoring scores the exact finished over.
    const prevLoopNumber = match.loopNumber;
    const prevInnings = match.innings;

    // 3. Persist updated match scoreboard state.
    Object.assign(match, nextMatchState, { lastSeq: seq });
    await match.save();

    // 4. Score predictions immediately when an over (or innings/match) finishes.
    const overFinished =
      (deliveryScore.isLegal && scoreAfterBall.legalBalls % 6 === 0) ||
      outcome.event === 'innings_end' ||
      outcome.event === 'loop_restart';

    if (overFinished && onOverCompleted) {
      try {
        await onOverCompleted({
          matchId,
          loopNumber: prevLoopNumber,
          innings: prevInnings,
          overNumber,
        });
      } catch (scoreError) {
        console.error('[Predictions] Over scoring error:', scoreError.message);
      }
    }

    const payload = {
      ball: formatBall(savedBall),
      match: formatMatch(match),
    };

    // 5. Broadcast live over WebSocket only after DB persistence succeeds.
    if (onBallPersisted) {
      onBallPersisted(matchId, payload);
    }

    // 6. Start AI commentary asynchronously AFTER ball broadcast — never block simulator/WS.
    if (onCommentaryTrigger) {
      Promise.resolve()
        .then(() => onCommentaryTrigger(payload.ball))
        .catch((err) => {
          console.error('[Commentary] Async error:', err.message);
        });
    }

    return payload;
  });
}

async function getAllMatches() {
  const matches = await Match.find({}).sort({ matchId: 1 });
  return matches.map(formatMatch);
}

async function getMatchById(matchId) {
  const match = await Match.findOne({ matchId });
  return formatMatch(match);
}

/**
 * Returns balls strictly after `since` in ascending `seq` order.
 * If `since` is null/undefined, returns the latest `limit` balls in ascending order.
 */
async function getBallsSince(matchId, since = null, limit = 50) {
  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match "${matchId}" not found.`, 404);
  }

  if (since !== null && since !== undefined) {
    const balls = await Ball.find({
      matchId,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean();
    return balls.map(formatBall);
  }

  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
  const latestDesc = await Ball.find({ matchId })
    .sort({ seq: -1 })
    .limit(safeLimit)
    .lean();

  return latestDesc.reverse().map(formatBall);
}

module.exports = {
  DEMO_MATCH_ID,
  SQUADS,
  BOWLERS,
  enqueueForMatch,
  setBallBroadcastHandler,
  setOverCompletedHandler,
  setCommentaryTriggerHandler,
  ensureDemoMatch,
  simulateNextBall,
  getAllMatches,
  getMatchById,
  getBallsSince,
  formatMatch,
  formatBall,
};
