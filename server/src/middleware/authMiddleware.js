const jwt = require('jsonwebtoken');
const { HttpError } = require('../utils/httpError');

/**
 * Requires "Authorization: Bearer <token>". On success the verified user id is placed on
 * req.userId. The id always comes from the signed token - never from the request body or URL.
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new HttpError(401, 'Please log in to continue.'));
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    req.userId = Number(payload.sub);
    return next();
  } catch (error) {
    const expired = error.name === 'TokenExpiredError';
    return next(new HttpError(401, expired ? 'Your session has expired. Please log in again.' : 'Invalid login token.'));
  }
}

module.exports = { requireAuth };
