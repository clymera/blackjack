# Strategy tables

Hand-written strategy tables for each variant. The hint button and the
post-hand decision review use these tables, which are implemented in the
advisor classes under [`server/src/domain`](../../server/src/domain).

They are written by hand because the published tables (for example on
Wizard of Odds) are hard to extract accurately.

| Variant | Table | Advisor |
|---|---|---|
| Double Down Madness | [`double-down-madness-strategy.txt`](./double-down-madness-strategy.txt) | `DoubleDownMadnessAdvisor.js` |
| Blackjack Down Under | [`down_under_strategy.txt`](./down_under_strategy.txt) | `DownUnderStrategyAdvisor.js` |
| Free Bet | [`free-bet-strategy.txt`](./free-bet-strategy.txt) | `FreeBetStrategyAdvisor.js` |
| Blackjack Switch | [`switch-strategy.txt`](./switch-strategy.txt) | `BlackjackSwitchStrategyAdvisor.js` |
| Zappit | [`zappit_strategy.txt`](./zappit_strategy.txt) | `ZappitStrategyAdvisor.js` |
| Zombie | [`zombie_strategy.txt`](./zombie_strategy.txt) | `ZombieStrategyAdvisor.js` |

Most tables use the format `<player hand>, <action> <dealer up card range>`,
where actions are `H` (hit), `S` (stand), `D` (double) and `P` (split).
Standard blackjack uses `BasicStrategyAdvisor.js`.
