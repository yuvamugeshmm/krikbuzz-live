const mongoose = require('mongoose');
const Match = require('../models/Match');
const Ball = require('../models/Ball');
const Prediction = require('../models/Prediction');
const { ALLOWED_BUCKETS } = require('../models/Prediction');
const AppError = require('../utils/AppError');
const { enqueueForMatch, setOverCompletedHandler } = require('./matchService');

let onLeaderboardUpdated = null;

function setLeaderboardBroadcastHandler(handler) {
  onLeaderboardUpdated = typeof handler === 'function' ? handler : null;
}

const BUCKET_INDEX = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

function getBucketForRuns(actualRuns) {
  const runs = Math.max(0, Number(actualRuns) || 0);
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Compares predicted bucket against actual total runs in an over.
 * - Exact bucket: 10 points
 * - Neighbouring bucket: 3 points
 * - Incorrect bucket: 0 points
 */
function evaluatePrediction(predictedBucket, actualRuns) {
  const actualBucket = getBucketForRuns(actualRuns);
  const diff = Math.abs(BUCKET_INDEX[predictedBucket] - BUCKET_INDEX[actualBucket]);

  if (diff === 0) return { points: 10, result: 'exact', actualBucket };
  if (diff === 1) return { points: 3, result: 'neighbour', actualBucket };
  return { points: 0, result: 'incorrect', actualBucket };
}

function formatPrediction(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id || doc.id),
    matchId: doc.matchId,
    userId: String(doc.userId),
    loopNumber: doc.loopNumber,
    innings: doc.innings,
    over: doc.over,
    bucket: doc.bucket,
    points: doc.points,
    actualRuns: doc.actualRuns,
    result: doc.result,
    isScored: doc.isScored,
    createdAt: doc.createdAt,
    scoredAt: doc.scoredAt,
  };
}

/**
 * Determines which 1-based over is currently in progress and which upcoming over is open.
 * - `Ball.overNumber` is 0-based (0 = Over 1, 1 = Over 2, ...).
 * - An over is considered STARTED (and LOCKED) as soon as ANY ball (including wide/no-ball)
 *   has been bowled in it OR `legalBalls > (over - 1) * 6`.
 */
async function computePredictionWindow(match) {
  const totalOvers = match.totalOvers || 5;
  const currentOverNumber = Math.floor((match.legalBalls || 0) / 6) + 1;
  const currentOverZeroBased = currentOverNumber - 1;

  const hasBallInCurrentOver =
    (match.legalBalls || 0) % 6 > 0 ||
    Boolean(
      await Ball.exists({
        matchId: match.matchId,
        loopNumber: match.loopNumber,
        innings: match.innings,
        overNumber: currentOverZeroBased,
      })
    );

  if (currentOverNumber > totalOvers) {
    return {
      currentOver: totalOvers,
      openOver: null,
      hasCurrentOverStarted: true,
      isLocked: true,
    };
  }

  if (!hasBallInCurrentOver) {
    return {
      currentOver: currentOverNumber,
      openOver: currentOverNumber,
      hasCurrentOverStarted: false,
      isLocked: false,
    };
  }

  const nextOver = currentOverNumber + 1;
  return {
    currentOver: currentOverNumber,
    openOver: nextOver <= totalOvers ? nextOver : null,
    hasCurrentOverStarted: true,
    isLocked: nextOver > totalOvers,
  };
}

async function getPredictionStatus(matchId, userId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    throw new AppError(`Match "${matchId}" not found.`, 404);
  }

  const window = await computePredictionWindow(match);
  const myPredictions = await Prediction.find({
    matchId,
    userId,
    loopNumber: match.loopNumber,
  })
    .sort({ innings: -1, over: -1 })
    .lean();

  // Also fetch recent scored predictions from previous loops so fans still see history.
  const recentScored = await Prediction.find({
    matchId,
    userId,
    isScored: true,
  })
    .sort({ scoredAt: -1, createdAt: -1 })
    .limit(10)
    .lean();

  return {
    matchId: match.matchId,
    matchName: match.name,
    loopNumber: match.loopNumber,
    innings: match.innings,
    totalOvers: match.totalOvers,
    currentOver: window.currentOver,
    openOver: window.openOver,
    hasCurrentOverStarted: window.hasCurrentOverStarted,
    isLocked: window.isLocked,
    allowedBuckets: ALLOWED_BUCKETS,
    myPredictions: myPredictions.map(formatPrediction),
    recentScored: recentScored.map(formatPrediction),
  };
}

/**
 * Submits a fan prediction for the upcoming over.
 * Runs inside the per-match queue shared with `simulateNextBall` so submission
 * and over-start locking can never race.
 */
async function submitPrediction({ matchId, userId, innings, over, bucket }) {
  if (!ALLOWED_BUCKETS.includes(bucket)) {
    throw new AppError(
      `Invalid bucket. Allowed values are: ${ALLOWED_BUCKETS.join(', ')}.`,
      400
    );
  }

  const inningsNum = Number(innings);
  const overNum = Number(over);

  if (!Number.isInteger(inningsNum) || (inningsNum !== 1 && inningsNum !== 2)) {
    throw new AppError('Innings must be 1 or 2.', 400);
  }
  if (!Number.isInteger(overNum) || overNum < 1) {
    throw new AppError('Over must be a positive integer.', 400);
  }

  return enqueueForMatch(matchId, async () => {
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      throw new AppError(`Match "${matchId}" not found.`, 404);
    }

    if (overNum > match.totalOvers) {
      throw new AppError(
        `Invalid over number. Match has ${match.totalOvers} overs per innings.`,
        400
      );
    }

    if (inningsNum !== match.innings) {
      throw new AppError(
        `Predictions are only accepted for the current innings (Innings ${match.innings}).`,
        400
      );
    }

    const overZeroBased = overNum - 1;
    const overAlreadyStarted =
      (match.legalBalls || 0) > overZeroBased * 6 ||
      Boolean(
        await Ball.exists({
          matchId,
          loopNumber: match.loopNumber,
          innings: inningsNum,
          overNumber: overZeroBased,
        })
      );

    if (overAlreadyStarted) {
      throw new AppError(
        `Prediction locked: Over ${overNum} has already started.`,
        409
      );
    }

    const window = await computePredictionWindow(match);
    if (window.openOver === null) {
      throw new AppError(
        'Prediction locked: no upcoming overs remain in this innings.',
        409
      );
    }

    if (overNum !== window.openOver) {
      throw new AppError(
        `Predictions are currently open only for upcoming Over ${window.openOver}.`,
        400
      );
    }

    try {
      const prediction = await Prediction.create({
        matchId,
        userId,
        loopNumber: match.loopNumber,
        innings: inningsNum,
        over: overNum,
        bucket,
        points: 0,
        actualRuns: null,
        result: 'pending',
        isScored: false,
      });

      return formatPrediction(prediction);
    } catch (error) {
      if (error.code === 11000) {
        throw new AppError(
          `You have already submitted a prediction for Innings ${inningsNum}, Over ${overNum}.`,
          409
        );
      }
      throw error;
    }
  });
}

/**
 * Calculates total runs (including ALL extras) for a completed over and scores
 * every unscored prediction for that over atomically (safe against retries/restarts).
 */
async function scoreCompletedOver({ matchId, loopNumber, innings, overNumber }) {
  const humanOver = overNumber + 1;

  const balls = await Ball.find({
    matchId,
    loopNumber,
    innings,
    overNumber,
  })
    .select('totalRuns')
    .lean();

  if (balls.length === 0) {
    return { scoredCount: 0, actualRuns: 0, over: humanOver, innings, loopNumber };
  }

  const actualRuns = balls.reduce((sum, ball) => sum + (Number(ball.totalRuns) || 0), 0);

  const pendingPredictions = await Prediction.find({
    matchId,
    loopNumber,
    innings,
    over: humanOver,
    isScored: false,
  })
    .select('_id bucket')
    .lean();

  let scoredCount = 0;
  const now = new Date();

  for (const pred of pendingPredictions) {
    const { points, result } = evaluatePrediction(pred.bucket, actualRuns);

    // Atomic guard `isScored: false` ensures no prediction can EVER be scored twice.
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, isScored: false },
      {
        $set: {
          actualRuns,
          points,
          result,
          isScored: true,
          scoredAt: now,
        },
      },
      { new: true }
    );

    if (updated) {
      scoredCount += 1;
    }
  }

  if (scoredCount > 0 && onLeaderboardUpdated) {
    const leaderboard = await getLeaderboard(matchId);
    onLeaderboardUpdated(matchId, {
      leaderboard,
      scored: { innings, over: humanOver, loopNumber, actualRuns, scoredCount },
    });
  }

  return { scoredCount, actualRuns, over: humanOver, innings, loopNumber };
}

/**
 * Restart-safety helper: finds any unscored predictions whose over has already completed
 * (either 6 legal balls or an innings/loop that already moved on) and scores them once.
 */
async function catchUpUnscoredPredictions(matchId = 'demo') {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return 0;

  const pendingGroups = await Prediction.aggregate([
    { $match: { matchId, isScored: false } },
    {
      $group: {
        _id: {
          loopNumber: '$loopNumber',
          innings: '$innings',
          over: '$over',
        },
      },
    },
  ]);

  let totalScored = 0;
  for (const group of pendingGroups) {
    const { loopNumber, innings, over } = group._id;
    const overNumber = over - 1;

    const isPastContext =
      loopNumber < match.loopNumber ||
      (loopNumber === match.loopNumber && innings < match.innings);

    const legalCount = await Ball.countDocuments({
      matchId,
      loopNumber,
      innings,
      overNumber,
      isLegal: true,
    });

    if (isPastContext || legalCount >= 6) {
      const res = await scoreCompletedOver({ matchId, loopNumber, innings, overNumber });
      totalScored += res.scoredCount;
    }
  }

  return totalScored;
}

/**
 * Returns ranked leaderboard sorted by:
 * points DESC, correctPredictions DESC, totalPredictions ASC, name ASC.
 * Never exposes emails, passwords, or JWTs.
 */
async function getLeaderboard(matchId) {
  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match "${matchId}" not found.`, 404);
  }

  const rows = await Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        points: { $sum: '$points' },
        correctPredictions: {
          $sum: { $cond: [{ $eq: ['$result', 'exact'] }, 1, 0] },
        },
        totalPredictions: { $sum: 1 },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    {
      $unwind: {
        path: '$user',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        name: { $ifNull: ['$user.name', 'Fan'] },
        points: 1,
        correctPredictions: 1,
        totalPredictions: 1,
      },
    },
    {
      $sort: {
        points: -1,
        correctPredictions: -1,
        totalPredictions: 1,
        name: 1,
        userId: 1,
      },
    },
  ]);

  // Standard competition ranking (tied points + correctPredictions share the same rank).
  let currentRank = 0;
  let prevPoints = null;
  let prevCorrect = null;

  return rows.map((row, index) => {
    if (row.points !== prevPoints || row.correctPredictions !== prevCorrect) {
      currentRank = index + 1;
      prevPoints = row.points;
      prevCorrect = row.correctPredictions;
    }
    return {
      ...row,
      rank: currentRank,
    };
  });
}

function registerPredictionHooks() {
  setOverCompletedHandler(scoreCompletedOver);
}

// Register immediately when module is loaded so auto-sim scores completed overs seamlessly.
registerPredictionHooks();

module.exports = {
  ALLOWED_BUCKETS,
  getBucketForRuns,
  evaluatePrediction,
  computePredictionWindow,
  getPredictionStatus,
  submitPrediction,
  scoreCompletedOver,
  catchUpUnscoredPredictions,
  getLeaderboard,
  setLeaderboardBroadcastHandler,
  registerPredictionHooks,
};
