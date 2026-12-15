# Design Diagrams

PlantUML source for the blackjack app's design documentation. Diagrams are grouped by subsystem:

- `server/` — the Node/WebSocket backend (`server/src/`)
- `client/` — the React frontend (`client/src/`)
- top level — cross-cutting concerns that don't belong to just one side (currently: deployment topology)

## Rendering

Requires PlantUML (`brew install plantuml`, or run the jar with `java`). To render everything to SVG:

```sh
plantuml -tsvg diagrams/**/*.puml
```

Or a single diagram:

```sh
plantuml -tpng diagrams/server/class-diagram.puml
```

## Server diagrams

| File | Covers |
|---|---|
| `class-diagram.puml` | Domain model (`Table`, `Player`, `Hand`, `Shoe`, variants, strategy advisors), plus `WebSocketServer`/`TableManager`, `ServerConfig`, and the metrics classes (`MetricsCollector`, `MetricsStore`) |
| `state-diagram-table-phase.puml` | `Table.phase` state machine (`WAITING → BETTING → PLAYING → ROUND_RESULT`), including the Blackjack Switch decision as a nested sub-state |
| `state-diagram-player-connection.puml` | Per-seat connection lifecycle (connected/disconnected, active/inactive) and the independent timers that govern each |
| `activity-diagram-round-lifecycle.puml` | One full round from `WAITING` through betting, playing, dealer settlement, and back to betting |
| `sequence-diagram-round-flow.puml` | Two-player message exchange for a full round, plus the betting-timeout race condition that was fixed (a sitting-out seat's stale bet used to crash the server) |

## Client diagrams

| File | Covers |
|---|---|
| `class-diagram.puml` | Component tree and hooks (`useGameState`, `useWebSocket`, `useIsMobile`, `useDashboardMetrics`): the routing shell (`App`, `AppHeader`, `GameApp`), the game components, and the dashboard components (`DashboardPage`, `HealthPanel`, `ActivityPanel`, `PlayerStatsPanel`) |
| `state-diagram-screen.puml` | The `lobby` / `game` screen state and what drives each transition |
| `state-diagram-websocket-connection.puml` | `useWebSocket`'s connection lifecycle, including the heartbeat that detects a "zombie" (silently dead) socket |
| `activity-diagram-user-flow.puml` | End-to-end user journey: join → bet → play → result → next round |
| `sequence-diagram-reconnect-heartbeat.puml` | The heartbeat/reconnect/REJOIN flow in detail — documents the mobile disconnect bugs that were fixed |

## Deployment diagram

| File | Covers |
|---|---|
| `deployment-diagram.puml` | Render + GitHub Actions topology: PR preview / staging / production environments, the deploy-hook and smoke-test flow for each, and the free-tier spin-down behavior |

## Notes

- The sequence diagrams (one per subsystem) were added beyond the requested class/state/activity set because this app's hardest bugs so far have all been about *timing* between client and server (reconnect races, betting-timeout races) — a dimension none of the other diagram types capture on their own.
- The deployment diagram was added because several past issues were platform/deployment-specific rather than code-specific (Render free-tier spin-down, staging vs. prod URL mixups).
