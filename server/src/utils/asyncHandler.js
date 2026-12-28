/** Express 4 does not catch errors thrown in async handlers. This passes them to the error middleware. */
const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

/** Wraps every function exported by a controller module. */
const wrapAll = (controller) =>
  Object.fromEntries(Object.entries(controller).map(([name, fn]) => [name, asyncHandler(fn)]));

module.exports = { asyncHandler, wrapAll };
