import { classify } from './classify'
import type { FailurePatch, Status, SyncFailure } from './types'

export const MAX_RETRIES = 3

export type Action =
  | { type: 'take' }
  | { type: 'retry' }
  | { type: 'resolve'; note: string }
  | { type: 'ignore'; note: string }
  | { type: 'reopen' }

export type ActionType = Action['type']

const ALLOWED: Record<Status, readonly ActionType[]> = {
  open: ['take', 'retry', 'resolve', 'ignore'],
  in_progress: ['retry', 'resolve', 'ignore'],
  // A flow owns the row while a retry is queued. Reopen is the way out if it never runs.
  retry_queued: ['reopen'],
  resolved: ['reopen'],
  ignored: ['reopen'],
}

/** Explains why an action is unavailable, or returns null when it is allowed. */
export function blockedReason(failure: SyncFailure, action: ActionType): string | null {
  if (!ALLOWED[failure.status].includes(action)) {
    return `Cannot ${action} a failure that is ${failure.status.replace('_', ' ')}.`
  }
  if (action === 'retry') {
    if (failure.retryCount >= MAX_RETRIES) return `Already retried ${MAX_RETRIES} times.`
    // Someone who has taken the failure may have fixed the data, so they can retry any reason.
    if (failure.status === 'open' && !classify(failure).retryable) {
      return 'Take this failure and fix the cause before retrying.'
    }
  }
  return null
}

/** Returns the fields to save for an action. Throws when the action is not allowed. */
export function applyAction(failure: SyncFailure, action: Action, user: string): FailurePatch {
  const blocked = blockedReason(failure, action.type)
  if (blocked) throw new Error(blocked)

  switch (action.type) {
    case 'take':
      return { status: 'in_progress', owner: user }
    case 'retry':
      return { status: 'retry_queued', retryCount: failure.retryCount + 1 }
    case 'resolve':
    case 'ignore': {
      const note = action.note.trim()
      if (!note) throw new Error('Add a note so the next person knows what happened.')
      return {
        status: action.type === 'resolve' ? 'resolved' : 'ignored',
        owner: failure.owner ?? user,
        resolutionNote: note,
      }
    }
    case 'reopen':
      return { status: 'open', owner: null, resolutionNote: null }
  }
}
