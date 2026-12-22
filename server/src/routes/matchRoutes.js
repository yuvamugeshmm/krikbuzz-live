const express = require('express');
const {
  listMatches,
  listMatchBalls,
  triggerSimulateBall,
} = require('../controllers/matchController');
const { protect } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/', listMatches);
router.get('/:id/balls', listMatchBalls);
router.post('/:id/simulate', protect, requireRole('admin'), triggerSimulateBall);

module.exports = router;
