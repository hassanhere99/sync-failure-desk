import { useCallback, useEffect, useState } from 'react'
import type { FailureRepository } from '../data/repository'
import type { NewFailure, SyncFailure } from '../domain/types'
import { applyAction, type Action } from '../domain/workflow'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function useFailures(repository: FailureRepository, user: string) {
  const [failures, setFailures] = useState<SyncFailure[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    repository
      .list()
      .then((rows) => active && setFailures(rows))
      .catch((cause) => active && setError(messageOf(cause)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [repository])

  /** Runs a save and reports whether it worked, so forms know when to clear. */
  const save = useCallback(async (work: () => Promise<void>) => {
    setSaving(true)
    setError(null)
    try {
      await work()
      return true
    } catch (cause) {
      setError(messageOf(cause))
      return false
    } finally {
      setSaving(false)
    }
  }, [])

  const act = useCallback(
    (failure: SyncFailure, action: Action) =>
      save(async () => {
        const updated = await repository.update(failure.id, applyAction(failure, action, user))
        setFailures((rows) => rows.map((row) => (row.id === updated.id ? updated : row)))
      }),
    [repository, save, user],
  )

  const log = useCallback(
    (input: NewFailure) =>
      save(async () => {
        const created = await repository.create(input)
        setFailures((rows) => [created, ...rows])
      }),
    [repository, save],
  )

  return { failures, loading, saving, error, act, log }
}
