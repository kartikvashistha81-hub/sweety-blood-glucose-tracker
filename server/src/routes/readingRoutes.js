const express = require('express');
const { wrapAll } = require('../utils/asyncHandler');
const controller = wrapAll(require('../controllers/readingController'));
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(requireAuth); // every reading endpoint is private

router.post('/', controller.createReading);
router.get('/', controller.listReadings);
router.get('/:id', controller.getReading);
router.put('/:id', controller.updateReading);
router.delete('/:id', controller.deleteReading);
module.exports = router;
