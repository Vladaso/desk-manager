# Command + Event Heuristics

This section describes the current backend heuristics for commanding desks and flagging events. They are implemented entirely in the backend poll cycle so the UI sees a clean, deterministic stream.

## Command Lifecycle

1. **Command creation**  
   - `POST /api/desks/:deskId/move` inserts a `desk_command` row with status `queued`, writes `desk_shadow.desired` (including `startedAt`), and sends the first `PUT /state` to the simulator.
2. **Poller reconciliation (runs every `pollIntervalSeconds` per org)**  
   - Fetches fresh snapshots and updates `desk_shadow.reported` + telemetry.
   - Runs `CommandOrchestrator.reconcileCommandState(deskId)` for each desk.
3. **Reconciliation logic**  
   - `distance = |reported.positionMm − desired.positionMm|`, `isStationary = speed_mms === 0`.
   - **Success** if `distance <= tolerance (≈5 mm)` **and** `isStationary`. Status → `succeeded`.
   - **Collision** if `reported.status === 'Collision'`. Sets status `failed` with `errorCode=collision`.
   - **Timeout** if the command has run for >90 seconds without convergence → `failed (timeout)`.
   - **Reassert** if distance > tolerance: resend the last desired target (`PUT /state`) and record `lastAssertAt`.
4. **Shots**  
   - This ensures the backend keeps your target pinned even if the simulator’s user simulation tries to move elsewhere. The success flag only toggles when the desk is truly “at rest” near the target.

## Event Filtering

- Events are emitted whenever a snapshot transitions into `Collision`, `PowerOff`, or `PowerOn`. They are stored in `public.desk_event`.
- The UI surfaces only events that occurred in the last 10 minutes (`RECENT_EVENT_WINDOW_MS = 10 min`). This prevents stale collisions from cluttering the dashboard.
- The SQL query in [`DeskTwinStore.listLatestEvents`](apps/backend/src/lib/desks/twin-store.ts) filters on `occurredAt >= now() - 10 minutes` before returning the latest event per desk.

## Poll Interval

- Each organization can choose `pollIntervalSeconds` (1–60). Updating it via `PUT /api/organizations` reconfigures the running poller immediately.
- Lower intervals refresh twins faster but increase load; keep defaults around 5 seconds for demo usage.

These heuristics keep the control path resilient, minimize false positives, and keep the UI responsive without overwhelming the simulator.
5. **Normalization**
- `startedAt`/`lastAssertAt` are stored as timestamps inside `desk_shadow.desired`. The orchestrator normalizes them to `Date` before comparing, so string blobs from the database no longer crash the poller.
