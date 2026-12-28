const express = require('express');
const { wrapAll } = require('../utils/asyncHandler');
const { signup, login, me } = wrapAll(require('../controllers/authController'));
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();
router.post('/signup', signup);
router.post('/login', login);
router.get('/me', requireAuth, me);
module.exports = router;
