import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameTable } from '../components/GameTable';

jest.mock('../hooks/useIsMobile', () => ({ useIsMobile: () => false }));

const noop = () => {};

const basePlayer = {
  seat: 1,
  name: 'Alice',
  chipBalance: 500,
  currentBet: 0,
  sittingOut: false,
  isInactive: false,
  cards: [],
  score: 0,
  status: null,
  hands: [],
};

const baseDealer = { cards: [], score: 0 };
const baseShoeInfo = { cardsRemaining: 200, totalCards: 312, runningCount: 0, trueCount: 0 };

function makeGameState(phase, playerOverrides = {}, extra = {}) {
  return {
    phase,
    players: [{ ...basePlayer, ...playerOverrides }],
    dealer: baseDealer,
    shoeInfo: baseShoeInfo,
    activeSeat: null,
    variant: 'standard',
    canDoubleDown: false,
    canAffordDouble: false,
    isFreeDouble: false,
    canSplit: false,
    canAffordSplit: false,
    isFreeSplit: false,
    switchDecisions: null,
    zapDecisions: null,
    turnDeadline: null,
    bettingDeadline: null,
    ...extra,
  };
}

const baseProps = {
  roundResult: null,
  reshuffled: false,
  hint: null,
  localSeat: 1,
  preRoundBalance: null,
  showCardCount: false,
  chatMessages: [],
  disconnectedSeats: new Set(),
  onSendChat: noop,
  onBuyChips: noop,
  onPlaceBet: noop,
  onSitOut: noop,
  onHit: noop,
  onStand: noop,
  onDoubleDown: noop,
  onSplit: noop,
  onHint: noop,
  onSwitch: noop,
  onKeep: noop,
  onSwitchHint: noop,
  onZap: noop,
  onDeclineZap: noop,
  onNewRound: noop,
  onLeave: noop,
  onBack: noop,
};

describe('GameTable — connecting state', () => {
  test('shows connecting message when gameState is null', () => {
    render(<GameTable {...baseProps} gameState={null} />);
    expect(screen.getByText(/connecting/i)).toBeInTheDocument();
  });

  test('shows connecting message when phase is WAITING', () => {
    render(<GameTable {...baseProps} gameState={makeGameState('WAITING')} />);
    expect(screen.getByText(/connecting/i)).toBeInTheDocument();
  });
});

describe('GameTable — BETTING phase', () => {
  test('renders BettingPanel heading when phase is BETTING', () => {
    render(<GameTable {...baseProps} gameState={makeGameState('BETTING')} />);
    expect(screen.getByRole('heading', { name: /place your bet/i })).toBeInTheDocument();
  });

  test('shows sitting out screen when local player is sitting out during BETTING', () => {
    const gs = makeGameState('BETTING', { sittingOut: true, currentBet: 0 });
    render(<GameTable {...baseProps} gameState={gs} />);
    expect(screen.getByRole('heading', { name: /sitting out/i })).toBeInTheDocument();
  });
});

describe('GameTable — PLAYING phase', () => {
  function playingState(playerOverrides = {}) {
    return makeGameState('PLAYING',
      {
        chipBalance: 490, currentBet: 10, score: 15, status: 'playing',
        cards: [{ rank: 'K', suit: 'spades' }, { rank: '5', suit: 'hearts' }],
        hands: [{ cards: [{ rank: 'K', suit: 'spades' }, { rank: '5', suit: 'hearts' }], score: 15, bet: 10, freeBetAmount: 0, status: 'playing' }],
        ...playerOverrides,
      },
      { activeSeat: 1 }
    );
  }

  test('renders player name in playing phase', () => {
    render(<GameTable {...baseProps} gameState={playingState()} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  test('renders Dealer label', () => {
    render(<GameTable {...baseProps} gameState={playingState()} />);
    expect(screen.getByText('Dealer')).toBeInTheDocument();
  });

  test('renders Blackjack heading', () => {
    render(<GameTable {...baseProps} gameState={playingState()} />);
    expect(screen.getByRole('heading', { name: /blackjack/i })).toBeInTheDocument();
  });

  test('shows "I\'m Back" banner when local player is inactive and sitting out', () => {
    const gs = makeGameState('PLAYING',
      { isInactive: true, sittingOut: true, currentBet: 0, cards: [], score: 0, hands: [], status: null },
      { activeSeat: null }
    );
    render(<GameTable {...baseProps} gameState={gs} />);
    expect(screen.getByText(/you were marked inactive/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /i'm back/i })).toBeInTheDocument();
  });

  test('calls onBack when I\'m Back button clicked', () => {
    const onBack = jest.fn();
    const gs = makeGameState('PLAYING',
      { isInactive: true, sittingOut: true, currentBet: 0, cards: [], score: 0, hands: [], status: null },
      { activeSeat: null }
    );
    render(<GameTable {...baseProps} gameState={gs} onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: /i'm back/i }));
    expect(onBack).toHaveBeenCalled();
  });

  test('does not show I\'m Back banner when player is not inactive', () => {
    render(<GameTable {...baseProps} gameState={playingState()} />);
    expect(screen.queryByText(/you were marked inactive/i)).not.toBeInTheDocument();
  });
});

describe('GameTable — Zappit zap/decline turn', () => {
  function zapPendingState() {
    return makeGameState('PLAYING',
      {
        chipBalance: 490, currentBet: 10, score: 16, status: 'playing',
        cards: [{ rank: '9', suit: 'spades' }, { rank: '7', suit: 'hearts' }],
        hands: [{ cards: [{ rank: '9', suit: 'spades' }, { rank: '7', suit: 'hearts' }], score: 16, bet: 10, freeBetAmount: 0, status: 'playing' }],
      },
      { activeSeat: 1, variant: 'zappit', zapDecisions: {} }
    );
  }

  test('shows Zap/Decline buttons instead of Hit/Stand when the local seat has not decided', () => {
    render(<GameTable {...baseProps} gameState={zapPendingState()} />);
    expect(screen.getByRole('button', { name: /^zap$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /decline/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^hit$/i })).not.toBeInTheDocument();
  });

  test('calls onZap when Zap button clicked', () => {
    const onZap = jest.fn();
    render(<GameTable {...baseProps} gameState={zapPendingState()} onZap={onZap} />);
    fireEvent.click(screen.getByRole('button', { name: /^zap$/i }));
    expect(onZap).toHaveBeenCalled();
  });

  test('shows normal Hit/Stand once the local seat has decided (zapDecisions[seat]=true)', () => {
    const gs = zapPendingState();
    gs.zapDecisions = { 1: true };
    render(<GameTable {...baseProps} gameState={gs} />);
    expect(screen.getByRole('button', { name: /^hit$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^zap$/i })).not.toBeInTheDocument();
  });

  test('non-zappit variants never show Zap/Decline buttons', () => {
    const gs = makeGameState('PLAYING',
      {
        chipBalance: 490, currentBet: 10, score: 15, status: 'playing',
        cards: [{ rank: 'K', suit: 'spades' }, { rank: '5', suit: 'hearts' }],
        hands: [{ cards: [{ rank: 'K', suit: 'spades' }, { rank: '5', suit: 'hearts' }], score: 15, bet: 10, freeBetAmount: 0, status: 'playing' }],
      },
      { activeSeat: 1 }
    );
    render(<GameTable {...baseProps} gameState={gs} />);
    expect(screen.queryByRole('button', { name: /^zap$/i })).not.toBeInTheDocument();
  });
});

describe('GameTable — ROUND_RESULT phase', () => {
  function roundResultState(chipBalance = 500) {
    return makeGameState('ROUND_RESULT',
      { chipBalance, currentBet: 0, cards: [], score: 0, hands: [], status: null },
      { activeSeat: null }
    );
  }

  test('shows OutOfChipsModal when player has 0 chips after round', () => {
    render(<GameTable {...baseProps} gameState={roundResultState(0)} />);
    expect(screen.getByText(/out of chips/i)).toBeInTheDocument();
  });

  test('does not show OutOfChipsModal when player still has chips', () => {
    render(<GameTable {...baseProps} gameState={roundResultState(500)} />);
    expect(screen.queryByText(/out of chips/i)).not.toBeInTheDocument();
  });

  test('calls onBuyChips from OutOfChipsModal', () => {
    const onBuyChips = jest.fn();
    render(<GameTable {...baseProps} gameState={roundResultState(0)} onBuyChips={onBuyChips} />);
    fireEvent.click(screen.getAllByRole('button', { name: /\+100/ })[0]);
    expect(onBuyChips).toHaveBeenCalledWith(100);
  });
});
