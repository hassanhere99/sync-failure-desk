import { useState } from 'react'
import { classify } from '../domain/classify'
import { STATUS_LABELS, type SyncFailure } from '../domain/types'
import { blockedReason, MAX_RETRIES, type Action } from '../domain/workflow'

interface Props {
  failure: SyncFailure
  saving: boolean
  onAction: (action: Action) => Promise<boolean>
}

export function FailureDetail({ failure, saving, onAction }: Props) {
  const [note, setNote] = useState('')
  const { label, hint } = classify(failure)
  const can = (type: Action['type']) => blockedReason(failure, type) === null
  const retryBlocked = blockedReason(failure, 'retry')
  const canClose = can('resolve')

  async function close(type: 'resolve' | 'ignore') {
    if (await onAction({ type, note })) setNote('')
  }

  return (
    <aside className="detail" aria-label={`Details for ${failure.recordRef}`}>
      <h2>{failure.recordRef}</h2>
      <p>
        <span className={`badge ${failure.status}`}>{STATUS_LABELS[failure.status]}</span>
      </p>

      <h3>{label}</h3>
      <p>{hint}</p>
      <pre>{failure.httpStatus ? `HTTP ${failure.httpStatus}: ` : ''}{failure.message}</pre>

      <dl>
        <dt>Owner</dt>
        <dd>{failure.owner ?? 'Unassigned'}</dd>
        <dt>Retries</dt>
        <dd>{failure.retryCount} of {MAX_RETRIES}</dd>
        {failure.resolutionNote && (
          <>
            <dt>Note</dt>
            <dd>{failure.resolutionNote}</dd>
          </>
        )}
      </dl>

      <div className="actions">
        {can('take') && (
          <button disabled={saving} onClick={() => onAction({ type: 'take' })}>Assign to me</button>
        )}
        {canClose && (
          <button
            disabled={saving || retryBlocked !== null}
            aria-describedby={retryBlocked ? 'retry-blocked' : undefined}
            onClick={() => onAction({ type: 'retry' })}
          >
            Queue retry
          </button>
        )}
        {can('reopen') && (
          <button disabled={saving} onClick={() => onAction({ type: 'reopen' })}>Reopen</button>
        )}
      </div>
      {canClose && retryBlocked && <p id="retry-blocked" className="muted">{retryBlocked}</p>}

      {canClose && (
        <div className="close-form">
          <label htmlFor="note">What happened?</label>
          <textarea id="note" rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
          <div className="actions">
            <button disabled={saving || !note.trim()} onClick={() => close('resolve')}>Resolve</button>
            <button disabled={saving || !note.trim()} onClick={() => close('ignore')}>Ignore</button>
          </div>
        </div>
      )}
    </aside>
  )
}
