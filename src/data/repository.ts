import type { FailurePatch, NewFailure, Status, SyncFailure } from '../domain/types'

export interface FailurePage {
  items: SyncFailure[]
  /** Pass it back as `pageToken` to get the next page. Null on the last page. */
  nextPageToken: string | null
}

/** What the UI needs from storage. Dataverse and the demo store both implement it. */
export interface FailureRepository {
  list(query: { status?: Status; pageToken?: string }): Promise<FailurePage>
  counts(): Promise<Record<Status, number>>
  create(input: NewFailure): Promise<SyncFailure>
  update(id: string, patch: FailurePatch): Promise<SyncFailure>
}
