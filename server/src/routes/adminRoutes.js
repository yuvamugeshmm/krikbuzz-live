const express = require('express');
const { getAdminStatus } = require('../controllers/adminController');
const { protect } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/status', protect, requireRole('admin'), getAdminStatus);

module.exports = router;
