import { getContext } from '@microsoft/power-apps/app'
import { createDataverseRepository, type SyncFailureService } from './dataverseRepository'
import { createDemoRepository } from './demoRepository'
import type { FailureRepository } from './repository'

export interface Connection {
  repository: FailureRepository
  user: string
  isDemo: boolean
}

// The Power Apps CLI generates this file for your own environment, so it is not in the repo.
// A glob returns nothing when the file is absent, where an import would break the build.
const generated = import.meta.glob<Record<string, unknown>>(
  '../generated/services/*syncfailures*Service.ts',
)

function isService(value: unknown): value is SyncFailureService {
  return (typeof value === 'function' || typeof value === 'object') && value !== null && 'getAll' in value
}

export async function connect(): Promise<Connection> {
  const load = Object.values(generated)[0]
  if (!load) {
    return { repository: createDemoRepository(), user: 'Demo user', isDemo: true }
  }

  const service = Object.values(await load()).find(isService)
  if (!service) throw new Error('The generated Dataverse service has no getAll method.')

  const { user } = await getContext()
  return {
    repository: createDataverseRepository(service),
    user: user.fullName ?? user.userPrincipalName ?? 'Unknown user',
    isDemo: false,
  }
}
