# The Sync Failure table

Create a solution with a publisher whose prefix is `sfd`, then add a table named **Sync Failure**. Its logical name must be `sfd_syncfailure`.

| Display name | Logical name | Type | Required |
| --- | --- | --- | --- |
| Record Ref (primary column) | `sfd_recordref` | Text, 100 | Yes |
| Source System | `sfd_sourcesystem` | Text, 100 | Yes |
| Target System | `sfd_targetsystem` | Text, 100 | Yes |
| HTTP Status | `sfd_httpstatus` | Whole number, 100 to 599 | No |
| Message | `sfd_message` | Multiple lines of text, 2000 | Yes |
| Status | `sfd_status` | Choice, see below | Yes |
| Owner Name | `sfd_ownername` | Text, 200 | No |
| Retry Count | `sfd_retrycount` | Whole number, minimum 0 | No |
| Resolution Note | `sfd_resolutionnote` | Multiple lines of text, 2000 | No |

The Status choice needs these exact values:

| Label | Value |
| --- | --- |
| Open | 100000000 |
| In progress | 100000001 |
| Retry queued | 100000002 |
| Resolved | 100000003 |
| Ignored | 100000004 |

If you use another prefix, change the column names in `src/data/dataverseRepository.ts` and the file pattern in `src/data/connect.ts` if the table name changes too.
