import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { ActionBar } from '../components/ActionBar';

describe('ActionBar — player turn', () => {
  test('Hit, Stand, and Hint buttons are enabled when isPlayerTurn=true', () => {
    render(<ActionBar isPlayerTurn={true} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    expect(screen.getByRole('button', { name: /hit/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /stand/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /hint/i })).not.toBeDisabled();
  });

  test('buttons are disabled when isPlayerTurn=false', () => {
    render(<ActionBar isPlayerTurn={false} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    expect(screen.getByRole('button', { name: /hit/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /stand/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /hint/i })).toBeDisabled();
  });

  test('calls onHit when Hit button clicked', () => {
    const onHit = jest.fn();
    render(<ActionBar isPlayerTurn={true} onHit={onHit} onStand={() => {}} onHint={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /hit/i }));
    expect(onHit).toHaveBeenCalledTimes(1);
  });

  test('calls onStand when Stand button clicked', () => {
    const onStand = jest.fn();
    render(<ActionBar isPlayerTurn={true} onHit={() => {}} onStand={onStand} onHint={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /stand/i }));
    expect(onStand).toHaveBeenCalledTimes(1);
  });

  test('calls onHint when Hint button clicked', () => {
    const onHint = jest.fn();
    render(<ActionBar isPlayerTurn={true} onHit={() => {}} onStand={() => {}} onHint={onHint} />);
    fireEvent.click(screen.getByRole('button', { name: /hint/i }));
    expect(onHint).toHaveBeenCalledTimes(1);
  });
});

describe('ActionBar — new round', () => {
  test('shows Play Again button when showNewRound=true', () => {
    render(<ActionBar isPlayerTurn={false} onNewRound={() => {}} showNewRound={true} />);
    expect(screen.getByRole('button', { name: /play again/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /hit/i })).not.toBeInTheDocument();
  });

  test('calls onNewRound when Play Again clicked', () => {
    const onNewRound = jest.fn();
    render(<ActionBar isPlayerTurn={false} onNewRound={onNewRound} showNewRound={true} />);
    fireEvent.click(screen.getByRole('button', { name: /play again/i }));
    expect(onNewRound).toHaveBeenCalledTimes(1);
  });
});
