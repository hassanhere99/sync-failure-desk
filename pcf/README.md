# Status badge control

A Power Apps Component Framework control that shows the `sfd_status` choice of the Sync Failure table as a coloured badge on model-driven app forms and views. The colours match the badges in the code app.

The text is the label stored in the column, so a renamed or translated choice displays correctly. Only the colour depends on the choice value (see [../docs/dataverse-table.md](../docs/dataverse-table.md)). An unrecognised value, and Ignored, get the neutral grey badge. An empty value shows nothing. The control only displays and never writes back.

This package is separate from the code app. It has its own `package.json`, and the root `npm run check` does not touch it.

Status: it builds and passes its tests. It has not been deployed to a Power Platform environment, so how it looks in a real form or view is untested.

## Develop

You need Node.js 22 or later.

```bash
cd pcf
npm ci
npm run check
```

`check` runs lint, tests and the build. The build writes the control to `out/controls/StatusBadge`. `StatusBadge/generated` is created by the build and is not committed.

`npm start` opens the PCF test harness.

## Deploy

You need the Power Platform CLI (`pac`) and either the .NET SDK or Visual Studio build tools. This folder has no `.pcfproj`, because `pac` creates it. Run this once in an empty folder and copy the `.pcfproj` it generates into `pcf/`:

```bash
pac pcf init --namespace SyncFailureDesk --name StatusBadge --template field
```

Then sign in and push from `pcf/`:

```bash
pac auth create --environment <environment-url>
pac pcf push --publisher-prefix sfd
```

Afterwards, open the Sync Failure form or view in the maker portal, choose the Status column, and add the Status badge control under Components.
