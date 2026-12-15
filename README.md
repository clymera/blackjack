# Blackjack

A real-time multiplayer blackjack game built with Node.js and React. Supports up to 6 players at a shared table, 7 game variants, in-game strategy hints, a post-hand decision review, and a live metrics dashboard. Ships with a full CI/CD pipeline — lint, test, deploy to staging, smoke test, deploy to production, and auto-tag a release on every merge to `main`.

**[Play it live](https://blackjack-client-mewz.onrender.com)** _(Render free tier — may take ~30s to wake up)_

> This project was built as a hands-on learning exercise in software engineering best practices using [Claude Code](https://claude.ai/code) as the primary development tool.

---

## Inspiration
Over spring break this year, while at a laundromat waiting for our clothes to dry, we used our pile of quarters and deck of cards and taught my two nephews basic blackjack. The younger one seemed especially interested in the strategy and always wanted to understand what was the right thing to do for each hand. I thought it would be really fun to create a game that he could play with the family and would help him learn and understand the strategy.

I've always really enjoyed playing blackjack and enjoy watching and playing the new variants when we see a new table in Las Vegas. I knew I wanted to include some of the variants that I always thought were the most fun. My favorites so far are Double Down Madness and Blackjack Down Under.

I also thought it would be interesting to include the current Hi-Lo count (a running tally that rises as low cards are dealt and falls as high cards are dealt, plus the true count per deck remaining) so I could compare how well I was performing with the current favorability of the remaining shoe.

This project started with the following prompt to Claude.
```
Initially, the system should allow a single player to connect and play basic blackjack by themselves at a table. Later after I am happy with the initial application, I would like for up to 6 players to be able to join the same table. 

For the initial application, I would like basic standard blackjack rules. After I am happy with the initial application, I would like to allow the program to support several blackjack variations (ex. double down madness, down under, switch)

For the initial application, the user does not bet.  After I am happy with the initial application, I would like to add a feature where the user sits down and purchases chips for their session. The user will then place a bet on each hand until their chips are gone or until they leave the table. 

Players should submit their name upon joining and all players should be able to see the names of other players at their table and view the game as it happens. 

I would like to include a hint button that can be pressed to suggest the ideal strategy for a player based upon the current hand. I would also like to provide feedback to the user at the end of each hand if they performed the correct action.  

Include a current count for each hand to help the user track their current score.
```
After clarifying a few design decisions, we created the plan in [`steps.txt`](./steps.txt) and began building. 

After I was happy with the initial version, I set up the CI/CD pipeline complete with linting, testing, and automatic Render deployments. I've added several more variants, a play-by-play decision correctness display, and a chat window for participants. New features were always added on feature branches, tested, and then merged when ready. I even had Claude auto-generate PlantUML design documentation. It has been a fun little project and a nice chance to practice AI software development with a game that I find enjoyable. 

If you are a blackjack expert, you may notice that the variants have been slightly simplified. There is no surrender (I never surrender!), no insurance, and blackjack pays 3:2 (except in Blackjack Switch and after a zap in Zappit, where it pays 1:1 — a core part of those variants). I had to hand-write the strategy tables for each variant (Claude does not read them well from Wizard of Odds and other game info websites). 

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js (built-in `http`), `ws` (WebSockets) |
| Frontend | React 19, Vite 8 |
| Database | SQLite (metrics only) |
| Testing | Jest, React Testing Library |
| Linting | ESLint (shared config) |
| CI/CD | GitHub Actions |
| Hosting | Render (free tier) |
| Monorepo tooling | concurrently, nodemon |

---

## Project Structure

```
/
├── .github/
│   ├── workflows/       ci.yml, deploy-staging.yml, deploy-prod.yml
│   └── dependabot.yml
├── diagrams/            PlantUML design docs (server, client, deployment)
├── docs/
│   ├── plans/           Original feature plans (CI/CD, dashboard, Down Under)
│   └── strategy/        Hand-written strategy tables per variant
├── server/
│   ├── scripts/         smoke-test.js (post-deploy check)
│   └── src/
│       ├── domain/      Core game logic (Card, Shoe, Hand, Table, variants, advisors)
│       ├── metrics/     MetricsStore (SQLite) + MetricsCollector
│       └── __tests__/   Jest tests
├── client/
│   └── src/
│       ├── components/  React components
│       ├── hooks/       useWebSocket, useGameState, useDashboardMetrics, useIsMobile
│       └── __tests__/   Jest + React Testing Library tests
├── architecture-decisions.md   Architecture decision records (ADRs)
├── render.yaml          Render service configuration (production)
└── steps.txt            Original step-by-step build plan
```

---

## Architecture

The codebase follows **SOLID** object-oriented design throughout.

**Single Responsibility** — Every class owns exactly one concept. `Shoe` manages card supply. `BettingService` handles chip math. `WebSocketServer` handles messaging, round orchestration and timers; card rules, payouts and strategy live in the domain layer.

**Open/Closed** — New game variants are added by implementing `IGameVariant`, never by modifying core classes (`Table`, `Shoe`, `Player`). The `VariantRegistry` maps variant names to instances at runtime.

**Liskov Substitution** — Any `IGameVariant` can replace `StandardVariant`. Any `IStrategyAdvisor` can be swapped into the hint system without breaking anything.

**Interface Segregation** — `IStrategyAdvisor` exposes only `getRecommendation()`. `IGameVariant` exposes only variant-specific hooks. No fat base classes.

**Dependency Inversion** — `Table` depends on injected abstractions. The `Shoe` is always injected — never instantiated inside game classes. This makes tests deterministic.

### Key Design Decisions

**One shared Shoe per table.** A single `Shoe` services all players. It is configured at server startup via `--decks` and `--reshuffle-threshold` CLI args, injected into the game, and is the *only* class that deals cards. Reshuffle never interrupts a round — it is checked after cards are returned post-round.

**`Table` is the aggregate root.** It holds all player seats, the dealer, the shared Shoe, and the active round. `TableManager` is the only class that touches WebSocket connections; it never contains game logic.

**Basic Strategy is a lookup table, not algorithmic.** This guarantees correctness and makes it auditable against published charts.

---

## Game Variants

Variants are pluggable via the `IGameVariant` interface. Each supplies its own rule modifications and a custom `IStrategyAdvisor` with accurate strategy tables.

| Variant | Key Rule Difference |
|---|---|
| **Standard** | Classic 6-deck blackjack, dealer hits soft 17 |
| **Free Bet** | Doubles and splits on qualifying hands cost no chips |
| **Blackjack Switch** | Dealt two hands; may swap second cards between them |
| **Double Down Madness** | Double down allowed on any number of cards, not just the first two |
| **Down Under** | Dealer's hole card tier (small/medium/high) is revealed before you act |
| **Zappit** | May discard and redraw a hard 15–18 before the dealer peeks |
| **Zombie** | Busts vs. dealer 7–A are "boxed" and win back if the dealer busts with 23+; dealer 22 pushes all standing hands |

---

## CI/CD Pipeline

Three GitHub Actions workflows cover the full delivery lifecycle.

```
feature/* → PR → dev → PR → main
               ↓               ↓
           staging         production
```

**`ci.yml`** — Runs on every pull request to `dev` or `main`.
1. ESLint on server and client
2. Jest with coverage upload as a workflow artifact
3. Vite build check (confirms `dist/` is non-empty)
4. Posts a preview environment comment on PRs targeting `dev`

**`deploy-staging.yml`** — Runs on merge to `dev`.
1. Triggers Render deploy hook for staging server
2. Polls `/health` every 15s (5-minute timeout)
3. Triggers Render deploy hook for staging client, polls until reachable
4. Runs `smoke-test.js` against staging
5. On failure: posts a comment on the triggering PR; production is not affected

**`deploy-prod.yml`** — Runs on merge to `main`.
1–4. Same deploy + health-check + smoke test sequence targeting production
5. Creates and pushes a timestamped git release tag (`v-YYYY-MM-DD-HH-MM`)

**Dependabot** auto-opens PRs for outdated npm packages (weekly) and GitHub Actions (monthly), all targeting `dev` so they flow through staging before reaching production.

Auto-deploy is **disabled** on all Render services. GitHub Actions controls every deploy via webhook — Render never deploys code that hasn't passed the pipeline.

The smoke test script (`server/scripts/smoke-test.js`) runs against the live environment after every deploy. It tests the `/health` endpoint, opens a WebSocket connection, completes a `JOIN` round-trip, confirms `GAME_STATE` is received, and verifies a clean disconnect.

---

## Testing

Server tests cover domain logic (Card, Shoe, Hand, Dealer, BettingService), all variants and their strategy advisors, multiplayer turn order and inactivity, WebSocket integration flows, metrics collection, and the health/metrics endpoints. Integration tests use real WebSocket connections, not mocks.

Client tests cover the React components and all four custom hooks using React Testing Library.

---

## Build Plan

The application was built incrementally across 7 phases, each with a defined goal, test suite, and verification step. The full step-by-step plan (tasks, Jest tests to write, and verification criteria for each step) is in [`steps.txt`](./steps.txt).

| Phase | Deliverable |
|---|---|
| **1 — Foundation** | Monorepo scaffold, ESLint, Jest config, core domain models (Card, Deck, Shoe, Hand, Dealer, Player, GameRound) with full unit tests |
| **2 — Single-Player MVP** | WebSocket server, session management, full game flow over WebSocket, React client (join, view cards, hit/stand/double/split) |
| **3 — Hint & Feedback** | Basic Strategy engine with lookup tables; in-game hint button; post-hand FeedbackPanel with per-decision color coding |
| **4 — Multiplayer** | Table aggregate root, up to 6 players, seat-order turn management, spectator view, idle seat hold with countdown |
| **5 — Betting** | Chip balance, buy-in flow, per-hand betting phase, 1:1/3:2/push payouts |
| **6 — Advanced Actions** | Double down and split (server + client), `canDoubleDown`/`canSplit` flags in game state |
| **7 — Game Variants + CI/CD + Dashboard** | `IGameVariant` plugin system, 7 game variants, CI/CD pipeline, metrics dashboard with live reconnect indicator |

---

## Observability

The server exposes a `GET /metrics` endpoint backed by a SQLite `MetricsStore`. `MetricsCollector` hooks into the game and connection lifecycle to record active connections, rounds played, hands dealt, and hourly activity.

**Metrics persistence:** On Render's free tier the disk is ephemeral, so metrics reset on each deploy or spin-down. A persistent disk or hosted database would be needed to keep long-term history (see ADR-14).

The client includes a **Dashboard** page with a `HealthPanel`, `ActivityPanel` (recharts bar chart of hourly activity), and `PlayerStatsPanel`, all backed by the `/metrics` endpoint via a `useDashboardMetrics` hook. A live/reconnecting footer indicator shows WebSocket connection status.

---

## Design Documentation

[`architecture-decisions.md`](./architecture-decisions.md) records the major technical decisions, who made them, the rationale, and the trade-offs — including an honest note on which decisions were made by the project owner vs. recommended during AI-assisted planning.

The [`diagrams/`](./diagrams/) directory contains PlantUML source for the full system design.

**Server:** class diagram, table phase state machine, player connection lifecycle, round activity flow, sequence diagram for a full multiplayer round (including the betting-timeout race condition fix)

**Client:** component tree and hooks, screen state machine, `useWebSocket` connection lifecycle, end-to-end user flow, reconnect/heartbeat sequence

**Deployment:** full Render + GitHub Actions topology — PR preview → staging → production, deploy-hook and smoke-test flow, free-tier spin-down behavior

---

## Running Locally

```bash
# Install all dependencies
npm install
npm install --prefix server
npm install --prefix client

# Run server and client concurrently (dev mode)
npm run dev

# Run all tests
npm run test

# Lint
npm run lint
```

The server defaults to a 6-deck shoe with a 0.75 reshuffle threshold. Override at startup:

```bash
node server/src/index.js --decks 4 --reshuffle-threshold 0.6
```

---

[`render.yaml`](./render.yaml) documents the production service configuration; the staging services use the same settings on the `dev` branch. The CI/CD pipeline plan and all Render setup steps are documented in [`docs/plans/cicd-plan.txt`](./docs/plans/cicd-plan.txt).
