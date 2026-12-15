import type { FailurePatch, NewFailure, Status, SyncFailure } from '../domain/types'

/** What the UI needs from storage. Dataverse and the demo store both implement it. */
export interface FailureRepository {
  list(filter?: { status?: Status }): Promise<SyncFailure[]>
  create(input: NewFailure): Promise<SyncFailure>
  update(id: string, patch: FailurePatch): Promise<SyncFailure>
}
