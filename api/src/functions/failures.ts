import { app } from '@azure/functions'
import { DefaultAzureCredential } from '@azure/identity'
import { createHandler } from '../handler.js'

const credential = new DefaultAzureCredential()

app.http('logFailure', {
  methods: ['POST'],
  route: 'failures',
  authLevel: 'function',
  handler: createHandler({
    env: process.env,
    fetch,
    getToken: async (scope) => (await credential.getToken(scope)).token,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }),
})
