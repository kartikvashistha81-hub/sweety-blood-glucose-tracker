const { HttpError } = require('../utils/httpError');

function notFoundHandler(req, res, next) {
  next(new HttpError(404, 'The requested endpoint was not found.'));
}

/** Last stop for every error. Only messages marked as safe are sent to the client. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Request body is not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(400).json({ success: false, message: 'Request body is too large.' });
  }
  if (err.expose && err.status) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  // Unexpected: log a short code/message server-side (no request data, passwords or tokens).
  console.error('Unexpected error:', err.code || err.name, err.message);
  return res.status(500).json({ success: false, message: 'Something went wrong. Please try again later.' });
}

module.exports = { notFoundHandler, errorHandler };
