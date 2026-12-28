const express = require('express');
const { wrapAll } = require('../utils/asyncHandler');
const controller = wrapAll(require('../controllers/reportController'));
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(requireAuth);

router.get('/daily', controller.dailyReport);
router.get('/month-to-date', controller.monthToDateReport);
router.get('/monthly', controller.monthlyReport);
module.exports = router;
