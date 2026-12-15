# Sync Failure Desk

A Power Apps code app for triaging failed syncs between business systems, such as a shift that payroll rejected. It names the likely cause of each failure, says what to do next, and tracks who is handling it.

Built with React, TypeScript, Vite and the Power Apps SDK. Data lives in a Dataverse table.

![The failure list with one record open](docs/screenshot.png)

**Status:** the app runs locally on demo data. It has not yet been deployed to a Power Platform environment, and the Dataverse path is tested against a fake service only.

## Run it locally

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Without a Dataverse connection the app uses sample records and shows a "Demo data" badge. The dev server also warns that `power.config.json` is missing, which is expected until you connect an environment.

`npm run check` runs lint, tests and the build. CI runs the same command.

## Connect it to Dataverse

You need a Power Platform environment with Dataverse, and an admin has to turn on **Power Apps code apps** under the environment's Features settings.

1. Create the table described in [docs/dataverse-table.md](docs/dataverse-table.md).
2. Sign in and register the app:

   ```bash
   npx pa auth login
   npx pa app init --display-name "Sync Failure Desk" --environment-id <environment-id>
   ```

3. Generate the Dataverse service:

   ```bash
   npx pa app add data-source --connector dataverse --table sfd_syncfailure
   ```

4. Run it against your environment with `npx pa app run`, then publish:

   ```bash
   npm run build
   npx pa app push
   ```

The generated files and `power.config.json` belong to one environment, so git ignores them.

## How it works

| Folder | What it does |
| --- | --- |
| `src/domain` | Classifies errors and decides which actions are allowed. No React or Dataverse code. |
| `src/data` | `FailureRepository` with two implementations: Dataverse and demo. |
| `src/ui` | React components and the `useFailures` hook. |
| `api` | Azure Functions endpoint that lets an integration log its own failures. It has [its own README](api/README.md). |
| `pcf` | Status badge control for model-driven apps. It has [its own README](pcf/README.md). |

- `connect.ts` looks for the generated Dataverse service at build time and falls back to demo data when there is none. A fresh clone therefore builds without a Power Platform account.
- The cause is worked out from the HTTP status and message each time, so improving a rule also corrects old records. The cost is that Dataverse cannot filter by cause.
- **Queue retry** only sets the status to `Retry queued`. A Power Automate flow has to pick up the row and resend the record. [docs/retry-flow.md](docs/retry-flow.md) describes that flow, which is not built yet.

## Known limits

- Dataverse caps each status count at 5000, so a status with more rows shows 5000 and the All count is the sum of the five capped counts.
- The rules in `src/domain/workflow.ts` run in the browser. Anyone with write access to the table can bypass them, so real enforcement needs Dataverse security roles or a plug-in.
- If two people edit the same failure, the last save wins.
