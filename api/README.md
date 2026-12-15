# Sync Failure Desk API

A small Azure Functions app that lets an integration log its own failures in the Sync Failure table, so nobody has to type them into the app.

**Status:** it has only been tested against a fake Dataverse. It has not been deployed or run against a real environment, so the 412 for an existing row, the throttling headers and the security role follow Microsoft's documentation and still need checking.

## What it does

`POST /api/failures` takes one failure and creates a row with status Open and retry count 0. The caller chooses `eventId`, a GUID that becomes the row id. Dataverse is asked to create the row only if that id does not exist yet. If it does, the API answers 200 with `duplicate: true` and changes nothing, so an integration can send the same event twice without overwriting someone's triage.

| Field | Rule |
| --- | --- |
| `eventId` | GUID |
| `recordRef`, `sourceSystem`, `targetSystem` | text, 1 to 100 characters after trimming |
| `httpStatus` | whole number from 100 to 599, or null, or left out |
| `message` | text, 1 to 2000 characters after trimming |

Answers: 201 created, 200 already existed, 400 invalid body (a list of `{ field, problem }`), 502 Dataverse failed, 503 Dataverse stayed busy (with a `Retry-After` header), 500 the app is not configured. On 429 or 503 from Dataverse it waits as `Retry-After` says and tries up to 3 times. The details are in [openapi.yaml](openapi.yaml), which is an OpenAPI 2.0 file that a Power Platform custom connector can import.

## Run it locally

You need Node.js 22, [Azure Functions Core Tools](https://learn.microsoft.com/azure/azure-functions/functions-run-local) v4, and a signed-in identity that can reach Dataverse (for example `az login`).

```bash
cd api
npm ci
cp local.settings.example.json local.settings.json
# set DATAVERSE_URL in local.settings.json
npm run build
func start
```

`npm run check` type checks, builds and runs the tests.

## Settings

`DATAVERSE_URL` is the only setting this app reads, for example `https://your-org.crm.dynamics.com`. It must start with https://. Without it every request gets a 500 and the log says what is wrong. The token comes from `DefaultAzureCredential` with the scope `{DATAVERSE_URL}/.default`, so in Azure turn on a managed identity for the function app.

## Dataverse side

Create the table described in [../docs/dataverse-table.md](../docs/dataverse-table.md). Then add an application user in the environment for the identity the function app runs as, and give it a security role that can create rows in the Sync Failure table. The request is an upsert limited to creating rows, so Dataverse may also ask for write permission on the table. That still needs checking in a real environment.

## Example

```bash
curl -X POST "https://your-function-app.azurewebsites.net/api/failures" \
  -H "x-functions-key: <function-key>" \
  -H "Content-Type: application/json" \
  -d '{
    "eventId": "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
    "recordRef": "SHIFT-1042",
    "sourceSystem": "Rota",
    "targetSystem": "Payroll",
    "httpStatus": 422,
    "message": "Employee id not found"
  }'
```
