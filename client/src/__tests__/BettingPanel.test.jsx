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
});
