import { useState } from 'react'
import type { Connection } from '../data/connect'
import { classify } from '../domain/classify'
import { STATUSES, STATUS_LABELS, type Status } from '../domain/types'
import { FailureDetail } from './FailureDetail'
import { LogFailureForm } from './LogFailureForm'
import { useFailures, type Filter } from './useFailures'

const countOf = (counts: Record<Status, number>, value: Filter) =>
  value === 'all' ? STATUSES.reduce((sum, status) => sum + counts[status], 0) : counts[value]

export function App({ repository, user, isDemo }: Connection) {
  const {
    filter, changeFilter, failures, counts, selected, select, hasMore, loadMore,
    loading, loadingMore, saving, error, act, log,
  } = useFailures(repository, user)
  const [showForm, setShowForm] = useState(false)

  return (
    <div className="app">
      <header>
        <h1>Sync Failure Desk</h1>
        {isDemo && <span className="badge demo">Demo data</span>}
        <span className="user">{user}</span>
        <button onClick={() => setShowForm((open) => !open)} aria-expanded={showForm}>
          {showForm ? 'Close form' : 'Log failure'}
        </button>
      </header>

      {error && <p role="alert" className="error">{error}</p>}

      {showForm && (
        <LogFailureForm
          saving={saving}
          onSubmit={async (input) => {
            const saved = await log(input)
            if (saved) {
              setShowForm(false)
              changeFilter('open')
            }
            return saved
          }}
        />
      )}

      <nav aria-label="Filter by status">
        {([...STATUSES, 'all'] as const).map((value) => (
          <button key={value} aria-pressed={filter === value} onClick={() => changeFilter(value)}>
            {value === 'all' ? 'All' : STATUS_LABELS[value]} {counts && <span>{countOf(counts, value)}</span>}
          </button>
        ))}
      </nav>

      <main>
        <section aria-label="Failures" className="list">
          {loading && <p>Loading failures…</p>}
          {!loading && !hasMore && failures.length === 0 && <p className="empty">No failures with this status.</p>}
          {failures.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Record</th>
                  <th>Route</th>
                  <th>Cause</th>
                  <th>Owner</th>
                  <th>Logged</th>
                </tr>
              </thead>
              <tbody>
                {failures.map((row) => (
                  <tr key={row.id} className={row.id === selected?.id ? 'selected' : undefined}>
                    <td>
                      <button className="link" onClick={() => select(row)}>
                        {row.recordRef}
                      </button>
                    </td>
                    <td>{row.sourceSystem} to {row.targetSystem}</td>
                    <td>{classify(row).label}</td>
                    <td>{row.owner ?? 'Unassigned'}</td>
                    <td>{new Date(row.occurredAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {hasMore && (
            <button onClick={loadMore} disabled={loadingMore}>Load more</button>
          )}
        </section>

        {selected ? (
          <FailureDetail
            key={selected.id}
            failure={selected}
            saving={saving}
            onAction={(action) => act(selected, action)}
          />
        ) : (
          <aside className="detail empty">Select a record to see the cause and next step.</aside>
        )}
      </main>
    </div>
  )
}
