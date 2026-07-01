# Design Diagrams

PlantUML source for the blackjack app's design documentation. Diagrams are grouped by subsystem:

- `server/` — the Node/WebSocket backend (`server/src/`)
- `client/` — the React frontend (`client/src/`)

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
| `class-diagram.puml` | Domain model (`Table`, `Player`, `Hand`, `Shoe`, variants, strategy advisors), plus `WebSocketServer`/`TableManager` |
| `state-diagram-table-phase.puml` | `Table.phase` state machine (`WAITING → BETTING → PLAYING → ROUND_RESULT`), including the Blackjack Switch decision as a nested sub-state |
| `state-diagram-player-connection.puml` | Per-seat connection lifecycle (connected/disconnected, active/inactive) and the independent timers that govern each |
| `activity-diagram-round-lifecycle.puml` | One full round from `WAITING` through betting, playing, dealer settlement, and back to betting |
| `sequence-diagram-round-flow.puml` | Two-player message exchange for a full round, plus the betting-timeout race condition that was fixed (a sitting-out seat's stale bet used to crash the server) |

## Client diagrams

| File | Covers |
|---|---|
| `class-diagram.puml` | Component tree and hooks (`useGameState`, `useWebSocket`, `useIsMobile`) — includes a note on `JoinScreen.jsx`, which is currently unused/dead code |
| `state-diagram-screen.puml` | The `lobby` / `game` screen state and what drives each transition |
| `state-diagram-websocket-connection.puml` | `useWebSocket`'s connection lifecycle, including the heartbeat that detects a "zombie" (silently dead) socket |
| `activity-diagram-user-flow.puml` | End-to-end user journey: join → bet → play → result → next round |
| `sequence-diagram-reconnect-heartbeat.puml` | The heartbeat/reconnect/REJOIN flow in detail — documents the mobile disconnect bugs that were fixed |

## Notes

- The sequence diagrams were added beyond the requested class/state/activity set because this app's hardest bugs so far have all been about *timing* between client and server (reconnect races, betting-timeout races) — a dimension none of the other diagram types capture on their own.
- Also worth considering later, not included here: a deployment diagram for the Render topology (client static site + server web service + WS upgrade), since that's a recurring source of production-only issues (spin-down, staging vs. prod URLs).
