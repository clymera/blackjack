import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ResultBanner } from '../components/GameTable';

const BASE_RESULT = {
  outcome: 'win',
  playerScore: 20,
  chipBalance: 600,
  actionLog: [],
  handResults: [{ outcome: 'win', playerScore: 20, bet: 100 }],
};

describe('ResultBanner — single hand', () => {
  test('shows outcome label', () => {
    render(<ResultBanner myResult={BASE_RESULT} dealerScore={17} playerName="Alice" />);
    expect(screen.getByText(/you win/i)).toBeInTheDocument();
  });

  test('shows player score and dealer score', () => {
    render(<ResultBanner myResult={BASE_RESULT} dealerScore={17} playerName="Alice" />);
    expect(screen.getByText(/Alice.*20.*Dealer.*17/)).toBeInTheDocument();
  });

  test('shows positive net change', () => {
    render(<ResultBanner myResult={BASE_RESULT} dealerScore={17} playerName="Alice" preRoundBalance={500} />);
    expect(screen.getByText('+100 chips')).toBeInTheDocument();
  });

  test('shows negative net change', () => {
    const result = { ...BASE_RESULT, outcome: 'lose', chipBalance: 400 };
    render(<ResultBanner myResult={result} dealerScore={20} playerName="Alice" preRoundBalance={500} />);
    expect(screen.getByText('-100 chips')).toBeInTheDocument();
  });

  test('shows zero net change for push', () => {
    const result = { ...BASE_RESULT, outcome: 'push', chipBalance: 500 };
    render(<ResultBanner myResult={result} dealerScore={20} playerName="Alice" preRoundBalance={500} />);
    expect(screen.getByText('0 chips')).toBeInTheDocument();
  });

  test('omits net change when preRoundBalance is not provided', () => {
    render(<ResultBanner myResult={BASE_RESULT} dealerScore={17} playerName="Alice" />);
    expect(screen.queryByText(/chips/)).not.toBeInTheDocument();
  });

  test('returns null when myResult is null', () => {
    const { container } = render(<ResultBanner myResult={null} dealerScore={17} playerName="Alice" />);
    expect(container).toBeEmptyDOMElement();
  });

  test('does not show "Hand 1:" label for single hand', () => {
    render(<ResultBanner myResult={BASE_RESULT} dealerScore={17} playerName="Alice" preRoundBalance={500} />);
    expect(screen.queryByText(/hand 1/i)).not.toBeInTheDocument();
  });
});

describe('ResultBanner — split hands', () => {
  const SPLIT_RESULT = {
    outcome: 'lose',        // primary (backwards compat — not used in multi-hand display)
    playerScore: 15,
    chipBalance: 700,       // started 1000, bet 300 total → 700 after 2 losses
    actionLog: [],
    handResults: [
      { outcome: 'lose', playerScore: 15, bet: 200 },  // hand 1: doubled, lost
      { outcome: 'lose', playerScore: 18, bet: 100 },  // hand 2: stood, lost
    ],
  };

  test('shows a row for each hand', () => {
    render(<ResultBanner myResult={SPLIT_RESULT} dealerScore={19} playerName="Alexis" preRoundBalance={1000} />);
    expect(screen.getByText(/hand 1/i)).toBeInTheDocument();
    expect(screen.getByText(/hand 2/i)).toBeInTheDocument();
  });

  test('shows each hand\'s outcome', () => {
    render(<ResultBanner myResult={SPLIT_RESULT} dealerScore={19} playerName="Alexis" preRoundBalance={1000} />);
    // Both hands lose — there should be two "You lose." entries
    expect(screen.getAllByText(/you lose/i)).toHaveLength(2);
  });

  test('shows each hand\'s score vs dealer', () => {
    render(<ResultBanner myResult={SPLIT_RESULT} dealerScore={19} playerName="Alexis" preRoundBalance={1000} />);
    // Hand 1: Alexis 15, Dealer 19
    expect(screen.getByText(/Alexis.*15.*Dealer.*19/)).toBeInTheDocument();
    // Hand 2: Alexis 18, Dealer 19
    expect(screen.getByText(/Alexis.*18.*Dealer.*19/)).toBeInTheDocument();
  });

  test('shows each hand\'s bet', () => {
    render(<ResultBanner myResult={SPLIT_RESULT} dealerScore={19} playerName="Alexis" preRoundBalance={1000} />);
    expect(screen.getByText(/Bet:.*200/)).toBeInTheDocument();
    expect(screen.getByText(/Bet:.*100/)).toBeInTheDocument();
  });

  test('shows correct total net change (-300, not -200)', () => {
    // Bug regression: net was previously computed from stale preRoundBalance
    // after split, resulting in -200 instead of -300.
    render(<ResultBanner myResult={SPLIT_RESULT} dealerScore={19} playerName="Alexis" preRoundBalance={1000} />);
    expect(screen.getByText('-300 chips')).toBeInTheDocument();
  });

  test('handles mixed outcomes across hands', () => {
    const mixed = {
      ...SPLIT_RESULT,
      handResults: [
        { outcome: 'win',  playerScore: 20, bet: 100 },
        { outcome: 'lose', playerScore: 14, bet: 100 },
      ],
    };
    render(<ResultBanner myResult={mixed} dealerScore={17} playerName="Bob" preRoundBalance={800} />);
    expect(screen.getByText(/you win/i)).toBeInTheDocument();
    expect(screen.getByText(/you lose/i)).toBeInTheDocument();
  });

  test('shows blackjack outcome label per hand', () => {
    const bjSplit = {
      ...SPLIT_RESULT,
      handResults: [
        { outcome: 'blackjack', playerScore: 21, bet: 100 },
        { outcome: 'lose',      playerScore: 14, bet: 100 },
      ],
    };
    render(<ResultBanner myResult={bjSplit} dealerScore={17} playerName="Carol" preRoundBalance={500} />);
    expect(screen.getByText(/blackjack/i)).toBeInTheDocument();
  });
});
