const {
  getPredictionStatus,
  submitPrediction,
  getLeaderboard,
} = require('../services/predictionService');

async function getMatchPredictionStatus(req, res, next) {
  try {
    const status = await getPredictionStatus(req.params.id, req.user.id);
    return res.status(200).json(status);
  } catch (error) {
    return next(error);
  }
}

async function createPrediction(req, res, next) {
  try {
    const { innings, over, bucket } = req.body || {};
    const prediction = await submitPrediction({
      matchId: req.params.id,
      userId: req.user.id,
      innings,
      over,
      bucket,
    });
    return res.status(201).json({ prediction });
  } catch (error) {
    return next(error);
  }
}

async function getMatchLeaderboard(req, res, next) {
  try {
    const leaderboard = await getLeaderboard(req.params.id);
    return res.status(200).json({ leaderboard });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getMatchPredictionStatus,
  createPrediction,
  getMatchLeaderboard,
};
