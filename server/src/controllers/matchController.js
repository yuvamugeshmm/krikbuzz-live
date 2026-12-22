const {
  getAllMatches,
  getBallsSince,
  simulateNextBall,
} = require('../services/matchService');

async function listMatches(_req, res, next) {
  try {
    const matches = await getAllMatches();
    return res.status(200).json({ matches });
  } catch (error) {
    return next(error);
  }
}

async function listMatchBalls(req, res, next) {
  try {
    const { id } = req.params;
    const rawSince = req.query.since;
    const rawLimit = req.query.limit;

    let since = null;
    if (rawSince !== undefined && rawSince !== '') {
      if (!/^\d+$/.test(String(rawSince))) {
        return res.status(400).json({
          message: 'Query parameter "since" must be a non-negative integer.',
        });
      }
      since = Number(rawSince);
    }

    let limit = 50;
    if (rawLimit !== undefined && rawLimit !== '') {
      if (!/^\d+$/.test(String(rawLimit)) || Number(rawLimit) < 1) {
        return res.status(400).json({
          message: 'Query parameter "limit" must be a positive integer.',
        });
      }
      limit = Number(rawLimit);
    }

    const balls = await getBallsSince(id, since, limit);
    return res.status(200).json({ balls });
  } catch (error) {
    return next(error);
  }
}

async function triggerSimulateBall(req, res, next) {
  try {
    const { id } = req.params;
    const result = await simulateNextBall(id);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = { listMatches, listMatchBalls, triggerSimulateBall };
