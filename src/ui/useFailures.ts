import { useCallback, useEffect, useRef, useState } from 'react'
import type { FailureRepository } from '../data/repository'
import type { NewFailure, Status, SyncFailure } from '../domain/types'
import { applyAction, type Action } from '../domain/workflow'

export type Filter = Status | 'all'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))
const queryOf = (filter: Filter) => (filter === 'all' ? {} : { status: filter })
const matches = (filter: Filter, failure: SyncFailure) => filter === 'all' || failure.status === filter

export function useFailures(repository: FailureRepository, user: string) {
  const [filter, setFilter] = useState<Filter>('open')
  const [failures, setFailures] = useState<SyncFailure[]>([])
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [counts, setCounts] = useState<Record<Status, number> | null>(null)
  const [picked, setPicked] = useState<SyncFailure | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Each page-one load and each filter change starts a new round. Answers from an older round are dropped.
  const round = useRef(0)
  const countsRound = useRef(0)

  useEffect(() => {
    const mine = ++round.current
    repository
      .list(queryOf(filter))
      .then((page) => {
        if (round.current !== mine) return
        setFailures(page.items)
        setNextPageToken(page.nextPageToken)
      })
      .catch((cause) => round.current === mine && setError(messageOf(cause)))
      .finally(() => round.current === mine && setLoading(false))
  }, [repository, filter])

  const refreshCounts = useCallback(() => {
    const mine = ++countsRound.current
    return repository
      .counts()
      .then((next) => countsRound.current === mine && setCounts(next))
      .catch((cause) => countsRound.current === mine && setError(messageOf(cause)))
  }, [repository])

  useEffect(() => {
    refreshCounts()
  }, [refreshCounts])

  const changeFilter = useCallback(
    (next: Filter) => {
      if (next === filter) return
      setFilter(next)
      setFailures([])
      setNextPageToken(null)
      setLoading(true)
      setLoadingMore(false)
      setError(null)
    },
    [filter],
  )

  const loadMore = useCallback(async () => {
    if (nextPageToken === null) return
    const mine = round.current
    setLoadingMore(true)
    setError(null)
    try {
      const page = await repository.list({ ...queryOf(filter), pageToken: nextPageToken })
      if (round.current !== mine) return
      setFailures((rows) => {
        const shown = new Set(rows.map((row) => row.id))
        return [...rows, ...page.items.filter((row) => !shown.has(row.id))]
      })
      setNextPageToken(page.nextPageToken)
    } catch (cause) {
      if (round.current === mine) setError(messageOf(cause))
    } finally {
      if (round.current === mine) setLoadingMore(false)
    }
  }, [repository, filter, nextPageToken])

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
        const mine = round.current
        const updated = await repository.update(failure.id, applyAction(failure, action, user))
        await refreshCounts()
        setPicked((current) => (current?.id === updated.id ? updated : current))
        if (round.current !== mine) return
        setFailures((rows) =>
          matches(filter, updated)
            ? rows.map((row) => (row.id === updated.id ? updated : row))
            : rows.filter((row) => row.id !== updated.id),
        )
      }),
    [repository, save, user, filter, refreshCounts],
  )

  const log = useCallback(
    (input: NewFailure) =>
      save(async () => {
        const mine = round.current
        const created = await repository.create(input)
        await refreshCounts()
        if (round.current !== mine || !matches(filter, created)) return
        setFailures((rows) => [created, ...rows.filter((row) => row.id !== created.id)])
      }),
    [repository, save, filter, refreshCounts],
  )

  // The detail panel keeps showing a failure that left the list, such as one just resolved under "Open".
  const selected = picked && (failures.find((row) => row.id === picked.id) ?? picked)

  return {
    filter,
    changeFilter,
    failures,
    counts,
    selected,
    select: setPicked,
    hasMore: nextPageToken !== null,
    loadMore,
    loading,
    loadingMore,
    saving,
    error,
    act,
    log,
  }
}
