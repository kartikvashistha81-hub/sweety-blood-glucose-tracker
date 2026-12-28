const { HttpError, respond } = require('../utils/httpError');
const { isValidDateString, todayString } = require('../utils/validation');
const { buildReport } = require('../services/reportService');

function reportHandler(type) {
  return async (req, res) => {
    const date = req.query.date === undefined ? todayString() : req.query.date;
    if (!isValidDateString(date)) {
      throw new HttpError(400, 'Please provide a valid date in YYYY-MM-DD format.');
    }
    const report = await buildReport(req.userId, type, date);
    return respond(res, 200, report.empty ? report.message : 'Report generated.', { report });
  };
}

module.exports = {
  dailyReport: reportHandler('daily'),
  monthToDateReport: reportHandler('month-to-date'),
  monthlyReport: reportHandler('monthly'),
};
