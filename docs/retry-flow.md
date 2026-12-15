# Retry flow (planned)

This Power Automate flow is not built yet. It would resend a record after someone selects **Queue retry**.

1. Trigger: Dataverse, "When a row is added, modified or deleted". Change type Modified, table Sync Failures, select columns `sfd_status`, filter rows `sfd_status eq 100000002`.
2. Call the target system's API for `sfd_recordref`.
3. If the call succeeds, set Status to Resolved and write a Resolution Note.
4. If it fails, set Status to Open, then save the new HTTP Status and Message.

The trigger filter also stops the flow from starting itself again, because steps 3 and 4 move the row out of `Retry queued`. The app allows three retries per failure.
