const { IGameVariant } = require('./IGameVariant');
const { PlayerStatus } = require('./Player');
const { BlackjackSwitchStrategyAdvisor } = require('./BlackjackSwitchStrategyAdvisor');

const _ADVISOR = new BlackjackSwitchStrategyAdvisor();

class BlackjackSwitchVariant extends IGameVariant {
  get name() { return 'blackjack-switch'; }
  get description() { return 'Blackjack Switch — two equal bets, switch second cards, even-money BJ, dealer 22 pushes'; }

  // Each player plays two hands simultaneously.
  getInitialHandCount() { return 2; }

  // After the deal, players may switch second cards between their two hands.
  requiresSwitchPhase() { return true; }

  // Double allowed on any two-card hand (including after split).
  canDoubleDown(hand) { return hand.getCards().length === 2; }

  // After playerSwitch resets hand statuses, BJ hands in later positions need
  // auto-skipping when play reaches them (switched-BJ = 21, no player action).
  autoPassBJHand(hand) { return hand.isBlackjack(); }

  // Peek on Ace or 10-value (US hole-card rules — same as standard default).
  shouldPeek(dealerUpCard) {
    return dealerUpCard.getValue() === 10 || dealerUpCard.rank === 'A';
  }

  // BJ pays even money (1:1, returned as 'win').
  // Dealer BJ: all lose, except natural player BJ pushes.
  // Dealer 22 busts: natural player BJ wins; all other surviving hands push.
  // Switched BJ (handStatus=BLACKJACK but switchHappened=true): treated as score 21 (no BJ payout).
  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust, switchHappened }) {
    const isBJ = handStatus === PlayerStatus.BLACKJACK;
    const isNaturalBJ = isBJ && !switchHappened;

    if (handStatus === PlayerStatus.BUST) return 'lose';
    if (dealerBJ) return isNaturalBJ ? 'push' : 'lose';
    if (dealerBust && dealerScore === 22) {
      // Natural BJ beats dealer 22; all other surviving hands push
      return isNaturalBJ ? 'win' : 'push';
    }
    if (dealerBust) return 'win'; // all surviving hands win (no BJ bonus needed, even money)
    if (isNaturalBJ) return 'win'; // even-money BJ payout (same as regular win)
    // Switched BJ (status=BLACKJACK, switchHappened) falls through to score comparison
    const score = (isBJ && switchHappened) ? 21 : playerScore;
    return score > dealerScore ? 'win' : score < dealerScore ? 'lose' : 'push';
  }

  getAdvisor(_holeCardTier) { return _ADVISOR; }
}

module.exports = { BlackjackSwitchVariant };
