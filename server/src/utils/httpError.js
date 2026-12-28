/** An error that carries an HTTP status and a message that is safe to show to the user. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

const respond = (res, status, message, data) =>
  res.status(status).json({ success: true, message, data: data === undefined ? {} : data });

module.exports = { HttpError, respond };
