import { useCallback, useEffect, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Navbar from '../components/Navbar.jsx'
import ReadingForm from '../components/ReadingForm.jsx'
import ReadingList from '../components/ReadingList.jsx'
import ReportCard from '../components/ReportCard.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import * as api from '../services/api.js'
import { formatDate, todayString } from '../utils/format.js'

const idle = { data: null, error: '', loading: true }
const HISTORY_PAGE_SIZE = 8

export default function Dashboard() {
  const { user } = useAuth()
  const [selectedDate, setSelectedDate] = useState(todayString())
  const [daily, setDaily] = useState(idle)
  const [monthToDate, setMonthToDate] = useState(idle)
  const [monthly, setMonthly] = useState(idle)
  const [history, setHistory] = useState({ data: null, error: '', loading: true })
  const [historyPage, setHistoryPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)

  const [formState, setFormState] = useState(null) // null | { reading? }
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState(null) // { type, text }

  const showNotice = useCallback((type, text) => {
    setNotice({ type, text })
    window.clearTimeout(showNotice.timer)
    showNotice.timer = window.setTimeout(() => setNotice(null), 4500)
  }, [])

  // Reports follow the selected date.
  useEffect(() => {
    let cancelled = false
    const load = (type, setter) => {
      setter((previous) => ({ ...previous, loading: true, error: '' }))
      api.getReport(type, selectedDate)
        .then((report) => !cancelled && setter({ data: report, error: '', loading: false }))
        .catch((error) => !cancelled && setter({ data: null, error: error.message, loading: false }))
    }
    load('daily', setDaily)
    load('month-to-date', setMonthToDate)
    load('monthly', setMonthly)
    return () => { cancelled = true }
  }, [selectedDate, refreshKey])

  // The full history list is paginated separately.
  useEffect(() => {
    let cancelled = false
    setHistory((previous) => ({ ...previous, loading: true, error: '' }))
    api.listReadings(historyPage, HISTORY_PAGE_SIZE)
      .then((data) => !cancelled && setHistory({ data, error: '', loading: false }))
      .catch((error) => !cancelled && setHistory({ data: null, error: error.message, loading: false }))
    return () => { cancelled = true }
  }, [historyPage, refreshKey])

  const refreshAll = () => setRefreshKey((key) => key + 1)

  const handleSave = async (payload) => {
    const editing = formState.reading
    const result = editing ? await api.updateReading(editing.id, payload) : await api.createReading(payload)
    setFormState(null)
    showNotice('success', result.message)
    refreshAll() // reports AND lists are reloaded from the server
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      const result = await api.deleteReading(pendingDelete.id)
      showNotice('success', result.message)
      setPendingDelete(null)
      // If the last item of the last history page was removed, step back one page.
      if (history.data && history.data.readings.length === 1 && historyPage > 1) setHistoryPage(historyPage - 1)
      refreshAll()
    } catch (error) {
      showNotice('error', error.message)
      setPendingDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const dailyReadings = daily.data?.readings || []
  const pagination = history.data?.pagination

  return (
    <>
      <Navbar />
      <main className="container">
        <div className="page-head">
          <div>
            <h1>Welcome back, {user?.name}</h1>
            <p className="muted">Showing {formatDate(selectedDate)}</p>
          </div>
          <div className="page-actions">
            <div className="field field-inline">
              <label htmlFor="selectedDate">Date</label>
              <input id="selectedDate" type="date" max={todayString()} value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setFormState({})}>+ Add reading</button>
          </div>
        </div>

        {notice && <p className={`alert ${notice.type === 'success' ? 'alert-success' : 'alert-error'}`} role={notice.type === 'success' ? 'status' : 'alert'}>{notice.text}</p>}

        <div className="grid">
          <ReportCard title="Daily report" report={daily.data} loading={daily.loading} error={daily.error}>
            {daily.data && !daily.data.empty && (
              <ReadingList readings={dailyReadings} onEdit={(reading) => setFormState({ reading })} onDelete={setPendingDelete} emptyMessage="" />
            )}
          </ReportCard>
          <ReportCard title="Month to date" report={monthToDate.data} loading={monthToDate.loading} error={monthToDate.error} />
          <ReportCard title="Previous month" report={monthly.data} loading={monthly.loading} error={monthly.error} />
        </div>

        <section className="card history" aria-busy={history.loading}>
          <div className="card-head"><h2>All readings</h2>{pagination && <span className="muted small">{pagination.total} total</span>}</div>
          {history.error && <p className="alert alert-error" role="alert">{history.error}</p>}
          {history.loading && !history.data && <p className="muted" role="status">Loading readings…</p>}
          {history.data && (
            <ReadingList readings={history.data.readings} onEdit={(reading) => setFormState({ reading })} onDelete={setPendingDelete}
              emptyMessage="You have no readings yet. Click “Add reading” to record your first one." />
          )}
          {pagination && pagination.totalPages > 1 && (
            <nav className="pager" aria-label="Readings pages">
              <button type="button" className="btn btn-small" disabled={historyPage <= 1} onClick={() => setHistoryPage(historyPage - 1)}>Previous</button>
              <span className="muted small">Page {pagination.page} of {pagination.totalPages}</span>
              <button type="button" className="btn btn-small" disabled={historyPage >= pagination.totalPages} onClick={() => setHistoryPage(historyPage + 1)}>Next</button>
            </nav>
          )}
        </section>
      </main>

      {formState && (
        <ReadingForm reading={formState.reading} defaultDate={selectedDate} onSubmit={handleSave} onCancel={() => setFormState(null)} />
      )}
      {pendingDelete && (
        <ConfirmDialog title="Delete this reading?" busy={deleting} onConfirm={handleDelete} onCancel={() => setPendingDelete(null)}
          message={`The ${pendingDelete.value} mg/dL reading from ${formatDate(pendingDelete.readingDate)} will be permanently removed.`} />
      )}
    </>
  )
}
