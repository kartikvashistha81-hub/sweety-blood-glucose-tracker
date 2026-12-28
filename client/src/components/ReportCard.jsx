import { formatRange } from '../utils/format.js'

export default function ReportCard({ title, report, loading, error, children }) {
  return (
    <section className="card" aria-busy={loading}>
      <div className="card-head">
        <h2>{title}</h2>
        {report && <span className="muted small">{formatRange(report.range)}</span>}
      </div>
      {loading && !report && <p className="muted" role="status">Loading report…</p>}
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {report && (
        report.empty ? (
          <p className="empty">{report.message}</p>
        ) : (
          <dl className="stats">
            <div className="stat"><dt>Highest</dt><dd>{report.highest}<small> mg/dL</small></dd></div>
            <div className="stat"><dt>Lowest</dt><dd>{report.lowest}<small> mg/dL</small></dd></div>
            <div className="stat"><dt>Average</dt><dd>{report.average.toFixed(1)}<small> mg/dL</small></dd></div>
            <div className="stat"><dt>Readings</dt><dd>{report.count}</dd></div>
          </dl>
        )
      )}
      {children}
    </section>
  )
}
