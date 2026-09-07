# Trade operations simulator

Local implementation exercise, separate from the frozen benchmark. Synthetic agency MBS trades only; no brokerage, real orders, authentication, or market data.

## Acceptance contract (defined before implementation)

1. Booking persists across database/service restarts. A repeated command ID returns its original result without creating another trade; reusing it for different content is rejected.
2. Amendment and cancellation require the current version. Two clients editing the same version cannot both succeed. Cancellation is terminal.
3. Every business mutation atomically writes its trade, immutable event, command receipt, and outgoing message.
4. The simulated counterparty deduplicates message IDs and never regresses to an older trade version. Confirmation duplicates and older confirmations cannot regress local reconciliation.
5. A delivery interrupted after the counterparty commits but before local acknowledgement remains pending. Retrying it recovers with one counterparty business effect. Restarting the actual service preserves this state.
6. A mismatched current confirmation produces a visible reconciliation break. Correct redelivery resolves it. An amendment invalidates the prior version's confirmation.
7. The UI supports booking, editing, cancelling, delivery, fault injection, recovery, and read-only historical replay. Failed writes and lost connections are visible. Historical replay disables mutation controls.
8. Tests exercise persistence, retries, conflicts, ordering, invalid input, cancellation and crash recovery independently of UI controls. Existing repository checks remain passing.

## Run locally

Requires Node >=22.18 (built-in `node:sqlite`). No new packages or external services.

- `npm run operations:server` — SQLite service on http://127.0.0.1:4318
- `npm run dev` — existing website; open `/operations` on its printed local URL
- `npm run operations:test` — isolated domain and HTTP/restart acceptance tests

The database lives in ignored `.tmp/operations/operations.sqlite`. Override with `OPERATIONS_DB`; use `OPERATIONS_PORT` to change the service port. The UI defaults to port 4318; `NEXT_PUBLIC_OPERATIONS_API` can set an explicit local API URL at build time. Stop and rerun the service to test a real restart. Existing data is never reset automatically.

## Architecture and limits

SQLite WAL transactions serialize mutations; expected versions prevent lost updates. The outgoing queue is committed with each trade mutation. Separate tables represent an independently committed simulated counterparty in the same local database. Delivery is at least once, with message-ID deduplication and monotonic version guards on both ends. An injected interruption throws between the two commits; process-restart tests additionally terminate/relaunch the HTTP service.

Replay reads full trade snapshots attached to historical events; it never rewinds durable state. The UI polls for cross-session updates while retaining the version captured when editing.

This is a single-machine multi-session simulator, not an authenticated multi-user production service. It binds to loopback, accepts browser origins only from localhost/127.0.0.1, and rejects cross-origin mutations without JSON. GitHub Pages can export the page but cannot host the SQLite service; publishing a functional shared service is a separate hosting decision. The website shows an explicit offline state if the local service is absent.
