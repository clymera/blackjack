import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { BettingPanel } from '../components/BettingPanel';

function makeState(chipBalance) {
  return {
    players: [{ seat: 1, name: 'Alice', chipBalance, currentBet: 0, cards: [], score: 0, status: 'playing' }],
  };
}

describe('BettingPanel', () => {
  test('Place Bet is disabled when bet amount is 0', () => {
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.getByRole('button', { name: /place bet/i })).toBeDisabled();
  });

  test('Place Bet is enabled after adding a bet increment', () => {
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '+10' }));
    expect(screen.getByRole('button', { name: /place bet/i })).toBeEnabled();
  });

  test('calls onPlaceBet with the correct amount', () => {
    const onPlaceBet = jest.fn();
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={onPlaceBet} />);
    fireEvent.click(screen.getByRole('button', { name: '+25' }));
    fireEvent.click(screen.getByRole('button', { name: /place bet/i }));
    expect(onPlaceBet).toHaveBeenCalledWith(25);
  });

  test('All In sets bet to full balance', () => {
    render(<BettingPanel gameState={makeState(200)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /all in/i }));
    expect(screen.getByTestId('bet-amount')).toHaveTextContent('200');
  });

  test('Clear resets bet to 0 and disables Place Bet', () => {
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '+50' }));
    fireEvent.click(screen.getByRole('button', { name: /clear/i }));
    expect(screen.getByRole('button', { name: /place bet/i })).toBeDisabled();
  });

  test('bet increment buttons disabled when balance is 0', () => {
    render(<BettingPanel gameState={makeState(0)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.getByRole('button', { name: '+10' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '+25' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '+50' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /all in/i })).toBeDisabled();
  });

  test('calls onBuyChips with the correct amount', () => {
    const onBuyChips = jest.fn();
    render(<BettingPanel gameState={makeState(0)} localSeat={1} onBuyChips={onBuyChips} onPlaceBet={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '+500' }));
    expect(onBuyChips).toHaveBeenCalledWith(500);
  });

  test('shows Sit Out This Hand button', () => {
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onSitOut={() => {}} />);
    expect(screen.getByRole('button', { name: /sit out/i })).toBeInTheDocument();
  });

  test('calls onSitOut when Sit Out button clicked', () => {
    const onSitOut = jest.fn();
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onSitOut={onSitOut} />);
    fireEvent.click(screen.getByRole('button', { name: /sit out/i }));
    expect(onSitOut).toHaveBeenCalled();
  });

  test('does not show Sit Out button when onSitOut prop is absent', () => {
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.queryByRole('button', { name: /sit out/i })).not.toBeInTheDocument();
  });

  test('shows Leave Table button when onLeave prop is provided', () => {
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onLeave={() => {}} />);
    expect(screen.getByRole('button', { name: /leave table/i })).toBeInTheDocument();
  });

  test('calls onLeave when Leave Table button is clicked', () => {
    const onLeave = jest.fn();
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onLeave={onLeave} />);
    fireEvent.click(screen.getByRole('button', { name: /leave table/i }));
    expect(onLeave).toHaveBeenCalled();
  });

  test('does not show Leave Table button when onLeave prop is absent', () => {
    render(<BettingPanel gameState={makeState(500)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.queryByRole('button', { name: /leave table/i })).not.toBeInTheDocument();
  });
});

describe('BettingPanel — waiting state', () => {
  function makeMultiState(p1Bet, p2Bet) {
    return {
      players: [
        { seat: 1, name: 'Alice', chipBalance: 500 - p1Bet, currentBet: p1Bet, cards: [], score: 0, status: 'playing' },
        { seat: 2, name: 'Bob',   chipBalance: 500 - p2Bet, currentBet: p2Bet, cards: [], score: 0, status: 'playing' },
      ],
    };
  }

  test('shows waiting message after local player places bet', () => {
    render(<BettingPanel gameState={makeMultiState(50, 0)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.getByText(/waiting for bob/i)).toBeInTheDocument();
  });

  test('shows bet amount and remaining chips in waiting state', () => {
    render(<BettingPanel gameState={makeMultiState(50, 0)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.getByText(/your bet/i)).toHaveTextContent('50');
    expect(screen.getByText(/chips remaining/i)).toHaveTextContent('450');
  });

  test('shows "starting round" message when all players have bet', () => {
    render(<BettingPanel gameState={makeMultiState(50, 25)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.getByText(/starting round/i)).toBeInTheDocument();
  });

  test('hides bet controls in waiting state', () => {
    render(<BettingPanel gameState={makeMultiState(50, 0)} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.queryByRole('button', { name: /place bet/i })).not.toBeInTheDocument();
  });
});

describe('BettingPanel — BettingCountdown', () => {
  test('shows countdown when bettingDeadline is set', () => {
    const deadline = Date.now() + 20000;
    const gs = { players: [{ seat: 1, name: 'Alice', chipBalance: 500, currentBet: 0 }], bettingDeadline: deadline };
    render(<BettingPanel gameState={gs} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.getByText(/time to bet/i)).toBeInTheDocument();
    expect(screen.getByText(/\d+s/)).toBeInTheDocument();
  });

  test('does not show countdown when bettingDeadline is null', () => {
    const gs = { players: [{ seat: 1, name: 'Alice', chipBalance: 500, currentBet: 0 }], bettingDeadline: null };
    render(<BettingPanel gameState={gs} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.queryByText(/time to bet/i)).not.toBeInTheDocument();
  });
});

describe('BettingPanel — sitting out state', () => {
  function makeSitOutState() {
    return {
      players: [
        { seat: 1, name: 'Alice', chipBalance: 500, currentBet: 0, sittingOut: true, cards: [], score: 0, status: 'playing' },
        { seat: 2, name: 'Bob',   chipBalance: 500, currentBet: 0, sittingOut: false, cards: [], score: 0, status: 'playing' },
      ],
    };
  }

  test('shows "Sitting Out" heading when local player is sitting out', () => {
    render(<BettingPanel gameState={makeSitOutState()} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onSitOut={() => {}} />);
    expect(screen.getByRole('heading', { name: /sitting out/i })).toBeInTheDocument();
  });

  test('hides bet controls when sitting out', () => {
    render(<BettingPanel gameState={makeSitOutState()} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onSitOut={() => {}} />);
    expect(screen.queryByRole('button', { name: /place bet/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sit out/i })).not.toBeInTheDocument();
  });

  test('shows waiting message for other players who have not yet bet', () => {
    render(<BettingPanel gameState={makeSitOutState()} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onSitOut={() => {}} />);
    expect(screen.getByText(/waiting for bob/i)).toBeInTheDocument();
  });

  test('shows I\'m Back button when inactive and sitting out', () => {
    const gs = {
      players: [{ seat: 1, name: 'Alice', chipBalance: 500, currentBet: 0, sittingOut: true, isInactive: true }],
    };
    const onBack = jest.fn();
    render(<BettingPanel gameState={gs} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} onBack={onBack} />);
    expect(screen.getByText(/you were marked inactive/i)).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: /i'm back/i });
    fireEvent.click(btn);
    expect(onBack).toHaveBeenCalled();
  });

  test('shows generic sitting out message when not inactive', () => {
    render(<BettingPanel gameState={makeSitOutState()} localSeat={1} onBuyChips={() => {}} onPlaceBet={() => {}} />);
    expect(screen.getByText(/sitting out this hand/i)).toBeInTheDocument();
  });
});
