import { useState } from 'react'
import type { Connection } from '../data/connect'
import { classify } from '../domain/classify'
import { STATUSES, STATUS_LABELS, type Status } from '../domain/types'
import { FailureDetail } from './FailureDetail'
import { LogFailureForm } from './LogFailureForm'
import { useFailures } from './useFailures'

type Filter = Status | 'all'

export function App({ repository, user, isDemo }: Connection) {
  const { failures, loading, saving, error, act, log } = useFailures(repository, user)
  const [filter, setFilter] = useState<Filter>('open')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const visible = failures.filter((row) => filter === 'all' || row.status === filter)
  const selected = failures.find((row) => row.id === selectedId) ?? null
  const countOf = (value: Filter) =>
    value === 'all' ? failures.length : failures.filter((row) => row.status === value).length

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
              setFilter('open')
            }
            return saved
          }}
        />
      )}

      <nav aria-label="Filter by status">
        {([...STATUSES, 'all'] as const).map((value) => (
          <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
            {value === 'all' ? 'All' : STATUS_LABELS[value]} <span>{countOf(value)}</span>
          </button>
        ))}
      </nav>

      <main>
        <section aria-label="Failures" className="list">
          {loading && <p>Loading failures…</p>}
          {!loading && visible.length === 0 && <p className="empty">No failures with this status.</p>}
          {visible.length > 0 && (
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
                {visible.map((row) => (
                  <tr key={row.id} className={row.id === selectedId ? 'selected' : undefined}>
                    <td>
                      <button className="link" onClick={() => setSelectedId(row.id)}>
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
