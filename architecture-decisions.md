# Blackjack Application — Architecture Decisions

A record of the major technical decisions for this project, who made them, and why they fit.

**A note on provenance:** Some decisions below were explicitly chosen by the project owner during planning. Others were recommendations made while writing plans. For the technology stack in particular, the choice came first and the rationale was written afterward, so those reasons describe why the choice fits, not a documented comparison of alternatives. Each entry is labeled accordingly.

---

## ADR-01: Node.js as the server runtime

- **Status:** Accepted
- **Decided by:** Project owner (the project was framed as a "NodeJS application" from the start)
- **Rationale (retrospective):**
  - Real-time play needs many long-lived WebSocket connections. Node's event-driven model handles this well, and the `ws` library is mature.
  - The server and client share one language, so message shapes, card values, and rules vocabulary don't need translating.
  - Render's free tier runs a persistent Node process with WebSocket support.
  - One toolchain (npm, Jest, ESLint) covers the whole monorepo.
- **Trade-offs:**
  - Node is single-threaded. This is fine for card-game logic but would matter for heavy computation.
- **Alternatives considered:** None were formally compared.

## ADR-02: React for the client

- **Status:** Accepted
- **Decided by:** Project owner (chosen from options offered: "JavaScript + Express + React")
- **Rationale (retrospective):**
  - The table UI is a function of server-sent game state. React re-renders hands, scores, turn indicators, and shoe status when `GAME_STATE` arrives.
  - The UI decomposes naturally into components (`PlayerSeat`, `DealerArea`, `ActionBar`, `HoleCardTierBadge`, and others).
  - Later features (lobby routing, `/dashboard`, a possible PWA or Capacitor wrap) build on the same codebase.
- **Trade-offs:**
  - Adds a build step (Vite) and a separate static-site deployment.
- **Alternatives considered:** Vanilla HTML/CSS was offered as an option; the owner chose React.

## ADR-03: Plain JavaScript instead of TypeScript

- **Status:** Accepted
- **Decided by:** Project owner (TypeScript was offered; JavaScript was chosen)
- **Rationale:** Lower setup overhead and a gentler learning curve.
- **Trade-offs:**
  - No compile-time checking of message payloads, hand objects, or interface contracts.
  - Interfaces such as `IGameVariant` and `IStrategyAdvisor` are conventions, not enforced contracts.
- **Revisit when:** Bugs around payload shapes or variant contracts become frequent. TypeScript is the natural upgrade path.

## ADR-04: WebSockets for all game communication

- **Status:** Accepted
- **Decided by:** Project owner
- **Rationale:** Every player must see the game as it happens, including other players' actions, so the server needs to push updates.
- **Design consequences:**
  - A JSON envelope: `{ type, event, payload }`.
  - `WebSocketServer` only routes messages and contains no game logic.
  - Heartbeat ping/pong and client auto-reconnect are required for hosting on Render.

## ADR-05: Express alongside the WebSocket server

- **Status:** Superseded
- **Decided by:** Project owner (chosen from the stack options)
- **Rationale:** Provides HTTP endpoints (`/health`, `/metrics`) and a standard place for future REST routes.
- **Outcome:** Node's built-in `http` module was enough for `/health` and `/metrics`, so Express was never added.

## ADR-06: SOLID principles and object-oriented design

- **Status:** Accepted
- **Decided by:** Project owner (explicit requirement)
- **Key applications:**
  - **Single Responsibility:** `Shoe` owns card supply, `Deck` is pure data, `BettingService` owns chip math, `MetricsCollector` owns metrics.
  - **Open/Closed:** Rule variations are added through `IGameVariant` and `GameRuleSet` without modifying core classes.
  - **Liskov:** Any variant or strategy advisor can replace another without breaking the table.
  - **Interface Segregation:** `IStrategyAdvisor` exposes only `getRecommendation()`.
  - **Dependency Inversion:** `Shoe`, variants, advisors, and the metrics collector are injected, never instantiated inside `GameRound` or `Table`.

## ADR-07: A single shared Shoe, configured at server startup

- **Status:** Accepted
- **Decided by:** Project owner
- **Decision:** One shoe serves the table. Deck count and reshuffle threshold come from `--decks` and `--reshuffle-threshold` (also readable from environment variables for Render). Reshuffle happens only between rounds, never mid-round.
- **Rationale:** Matches real casino play and keeps round state simple.

## ADR-08: Game variants as pluggable `IGameVariant` implementations

- **Status:** Accepted
- **Decided by:** Project owner (variants requested); architecture proposed during planning
- **Decision:** Standard blackjack is the base. Five additional variants are registered in `VariantRegistry` as `IGameVariant` implementations, with no changes to core game classes: Free Bet, Blackjack Switch, Double Down Madness, Down Under (Excalibur), and Zappit.
- **Notable rule decisions:**
  - Double Down Madness: all non-busted hands push against a dealer 22.
  - Down Under (Excalibur): all non-busted hands push against a dealer 22. The owner chose this simpler rule over the Barona-style exceptions published on Wizard of Odds.
  - The Down Under hole-card tier (small/medium/high) is revealed to players, but the card itself stays hidden until the dealer reveals it.
  - Zappit: players may discard and redraw a hard 15–18 before the dealer peeks; eligibility is restricted to exactly the initial two dealt cards.

## ADR-09: Basic Strategy as lookup tables for the hint system

- **Status:** Accepted
- **Decided by:** Project owner
- **Decision:** The in-game hint system uses lookup-table Basic Strategy rather than a count-based recommendation engine. Each variant supplies its own `IStrategyAdvisor` implementation.
- **Rationale:** Lookup tables can be audited directly against published charts, which matters when coaching players on correct play.
- **Note:** A Hi-Lo card counter (`HiLoCounter`) is also present in the app as a live display feature for players who want to follow the count. It is separate from the hint system and does not influence strategy recommendations.
- **Caveat:** The Down Under charts on Wizard of Odds assume Barona push-22 rules, so they are an approximation for the Excalibur rule.

## ADR-10: Jest for tests, written alongside each feature

- **Status:** Accepted
- **Decided by:** Project owner
- **Decision:** Every step includes its own unit tests and a verification checkpoint. Coverage thresholds are enforced in CI.

## ADR-11: Incremental, phase-based delivery

- **Status:** Accepted
- **Decided by:** Project owner (explicit requirement)
- **Decision:** Features are added in small steps, each ending in something testable. The single-player MVP was validated before multiplayer, betting, split/double, and variants.

## ADR-12: Hosting on Render's free tier

- **Status:** Accepted
- **Decided by:** Recommended during planning, adopted by the project owner
- **Rationale:** Render supports a persistent Node process and WebSockets, unlike serverless platforms such as Vercel or Netlify. The client is deployed as a free Static Site and the server as a Web Service.
- **Trade-offs:**
  - Free web services spin down after 15 minutes of inactivity, so the first request after a quiet period takes about a minute.
  - The filesystem is not guaranteed to persist if Render replaces the instance.

## ADR-13: CI/CD with GitHub Actions and a feature → dev → main branch flow

- **Status:** Accepted
- **Decided by:** Project owner selected the full pipeline; details proposed during planning
- **Decision:**
  - `dev` deploys to staging and `main` deploys to production.
  - Render auto-deploy is disabled; GitHub Actions triggers deploys through deploy hooks.
  - Lint, tests, coverage, and a build check gate every PR.
  - Post-deploy smoke tests run against `/health` and a real WebSocket JOIN round trip.
  - Dependabot opens dependency PRs targeting `dev`.

## ADR-14: SQLite (better-sqlite3) for historical metrics

- **Status:** Accepted
- **Decided by:** Project owner chose historical persistence; SQLite recommended during planning
- **Rationale:** Real queries, atomic writes, and no extra Render service. A JSON file would risk corruption from concurrent writes.
- **Trade-offs:** On Render's free tier the disk is ephemeral, so metrics reset on each deploy or spin-down. Keeping long-term history would need a persistent disk or a hosted database (for example Turso).

## ADR-15: Public dashboard as a route in the existing React app

- **Status:** Accepted
- **Decided by:** Project owner
- **Decision:** `/dashboard` is public. It loads initial data from `GET /metrics`, then receives live `METRICS_UPDATE` events over the existing WebSocket. `MetricsCollector` is injected into game classes, so game logic stays unaware of storage.

---

## Open Questions to Revisit

1. **TypeScript:** Adopt it if payload or interface bugs become common (ADR-03).
2. **Metrics persistence:** Move off the free-tier filesystem if losing history matters (ADR-12, ADR-14).
3. **Down Under strategy:** Derive Excalibur-specific tables if exact optimal play matters (ADR-09).
4. **App Store distribution:** A PWA is the lowest-effort path, with Capacitor as the next step. React Native would be a larger rewrite. This is not yet decided.
