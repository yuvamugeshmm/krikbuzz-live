const express = require('express');
const {
  listMatches,
  listMatchBalls,
  triggerSimulateBall,
} = require('../controllers/matchController');
const {
  getMatchPredictionStatus,
  createPrediction,
  getMatchLeaderboard,
} = require('../controllers/predictionController');
const {
  listChatMessages,
  postChatMessage,
} = require('../controllers/chatController');
const { askMatch } = require('../controllers/askController');
const { protect } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

// Day 2 match routes
router.get('/', listMatches);
router.get('/:id/balls', listMatchBalls);
router.post('/:id/simulate', protect, requireRole('admin'), triggerSimulateBall);

// Day 3 prediction, leaderboard & chat routes
router.get('/:id/predictions', protect, getMatchPredictionStatus);
router.post('/:id/predictions', protect, createPrediction);
router.get('/:id/leaderboard', getMatchLeaderboard);
router.get('/:id/chat', listChatMessages);
router.post('/:id/chat', protect, postChatMessage);

// Day 4 Gemini AI Ask the Match endpoint
router.post('/:id/ask', protect, askMatch);

module.exports = router;
