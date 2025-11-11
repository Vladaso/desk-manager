# Desk Manager API Overview

Small catalog covering the WiFi2BLE integration endpoints, command/event flow, and poller tuning.

## 1. Root Catalog

- `GET /` – Public summary grouped by access level.
- `GET /health` – Returns `{ "message": "OK" }`.

## 2. Authentication & Organizations

- `GET /api/auth/get-session` – Returns the current session, organization, and role.
- `PUT /api/organizations` – Admin-only. Accepts `{ name?, wifiBleBoxUrl?, pollIntervalSeconds? }`.
  * `wifiBleBoxUrl` updates the simulator bridge URL and restarts the poller.
  * `pollIntervalSeconds` (1–60) controls how frequently the per-org poller refreshes; changing it restarts the poller with the new interval.
- `GET /api/organizations/members` – List members via Better Auth.

## 3. Desk Ingestion & Twin Management

- `GET /api/desks/status` – `{ configured, wifiBleBoxUrl, lastSyncedAt, status, polling, deskCount }`.
- `POST /api/desks/sync` – One-shot import from the simulator (triggered by “Sync Now”); on success it sets `wifi_ble_status = connected` so the dashboard leaves the error state automatically.
- `GET /api/desks` – Twin snapshots enriched with `metadata`, `latestCommand`, and `latestEvent`, plus version/updatedAt.
- `GET /api/desks/:deskId` – Single twin.
- `GET /api/desks/:deskId/metadata` – Returns `public.desk_metadata`.
- `POST /api/desks/:deskId/sync` – Refresh a single desk.
- `GET /api/desks/:deskId/commands` – Returns the most recent command for auditing.
- `GET /api/desks/:deskId/events` – Returns the latest collision/power events; the UI surfaces only those from the past 10 minutes.

### Persistence

- `public.desk` – Desk identity per organization.
- `public.desk_shadow` – Latest reported/desired.
- `public.desk_state_timeseries` – Telemetry log.
- `public.desk_metadata` – Bounds/capabilities.
- `public.desk_command` – Command queue/status.
- `public.desk_event` – Collision/power events.

## 4. Commands & Events

- `POST /api/desks/:deskId/move` – Issue a move: insert a command row, set `desk_shadow.desired`, call the simulator, then let the poller mark it succeeded or failed.
- The poller compares snapshots and emits `collision`, `power_off`, and `power_on` events into `public.desk_event`.

## 5. Suggested Telemetry

- `GET /api/desks/:deskId/timeseries?since=&until=&limit=` – `desk_state_timeseries`.
- `GET /api/desks/timeseries?deskIds=&since=&until=&limit=` – Multi-desk view for timelines.
- `GET /api/desks/:deskId/events?since=&until=&limit=` – Event markers.
- `GET /api/desks/:deskId/health?window=24h` – Derived metrics (last collision, uptime).

## 6. Access Levels

| Level | Description |
| --- | --- |
| Public | `/`, `/health` |
| Authenticated | Session info, status, twin listing, metadata, events, sync |
| Admin | Update org (URL/poll interval), move commands, force sync |

Pollers stay scoped per organization (`organization.wifiBleBoxUrl` + `pollIntervalSeconds`), so tenants stay isolated.
