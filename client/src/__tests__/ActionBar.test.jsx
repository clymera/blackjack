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

describe('ActionBar — double down & split', () => {
  test('Double Down button shown when canDoubleDown=true', () => {
    render(<ActionBar isPlayerTurn={true} canDoubleDown={true} onHit={() => {}} onStand={() => {}} onHint={() => {}} onDoubleDown={() => {}} />);
    expect(screen.getByRole('button', { name: /double down/i })).toBeInTheDocument();
  });

  test('Double Down button hidden when canDoubleDown=false', () => {
    render(<ActionBar isPlayerTurn={true} canDoubleDown={false} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    expect(screen.queryByRole('button', { name: /double down/i })).not.toBeInTheDocument();
  });

  test('Split button shown when canSplit=true', () => {
    render(<ActionBar isPlayerTurn={true} canSplit={true} canAffordSplit={true} onHit={() => {}} onStand={() => {}} onHint={() => {}} onSplit={() => {}} />);
    expect(screen.getByRole('button', { name: /split/i })).toBeInTheDocument();
  });

  test('Split button hidden when canSplit=false', () => {
    render(<ActionBar isPlayerTurn={true} canSplit={false} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    expect(screen.queryByRole('button', { name: /split/i })).not.toBeInTheDocument();
  });

  test('Split button shown but disabled when canSplit=true and canAffordSplit=false', () => {
    render(<ActionBar isPlayerTurn={true} canSplit={true} canAffordSplit={false} onHit={() => {}} onStand={() => {}} onHint={() => {}} onSplit={() => {}} />);
    expect(screen.getByRole('button', { name: /split/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /split/i })).toBeDisabled();
  });

  test('Split button has tooltip when canSplit=true and canAffordSplit=false', () => {
    render(<ActionBar isPlayerTurn={true} canSplit={true} canAffordSplit={false} onHit={() => {}} onStand={() => {}} onHint={() => {}} onSplit={() => {}} />);
    expect(screen.getByRole('button', { name: /split/i })).toHaveAttribute('title', 'Insufficient chips to split');
  });

  test('calls onDoubleDown when Double Down clicked', () => {
    const onDoubleDown = jest.fn();
    render(<ActionBar isPlayerTurn={true} canDoubleDown={true} canAffordDouble={true} onHit={() => {}} onStand={() => {}} onHint={() => {}} onDoubleDown={onDoubleDown} />);
    fireEvent.click(screen.getByRole('button', { name: /double down/i }));
    expect(onDoubleDown).toHaveBeenCalledTimes(1);
  });

  test('calls onSplit when Split clicked', () => {
    const onSplit = jest.fn();
    render(<ActionBar isPlayerTurn={true} canSplit={true} canAffordSplit={true} onHit={() => {}} onStand={() => {}} onHint={() => {}} onSplit={onSplit} />);
    fireEvent.click(screen.getByRole('button', { name: /split/i }));
    expect(onSplit).toHaveBeenCalledTimes(1);
  });

  test('Double Down and Split buttons disabled when not player turn', () => {
    render(<ActionBar isPlayerTurn={false} canDoubleDown={true} canSplit={true} canAffordSplit={true} onHit={() => {}} onStand={() => {}} onHint={() => {}} onDoubleDown={() => {}} onSplit={() => {}} />);
    expect(screen.getByRole('button', { name: /double down/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /split/i })).toBeDisabled();
  });
});

describe('ActionBar — Zappit zap/decline decision', () => {
  test('shows Zap and Decline buttons, hides Hit/Stand, when isPreZapTurn=true', () => {
    render(<ActionBar isPlayerTurn={true} isPreZapTurn={true} onZap={() => {}} onDeclineZap={() => {}} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    expect(screen.getByRole('button', { name: /^zap$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /decline/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /hit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /stand/i })).not.toBeInTheDocument();
  });

  test('calls onZap when Zap button clicked', () => {
    const onZap = jest.fn();
    render(<ActionBar isPlayerTurn={true} isPreZapTurn={true} onZap={onZap} onDeclineZap={() => {}} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^zap$/i }));
    expect(onZap).toHaveBeenCalledTimes(1);
  });

  test('calls onDeclineZap when Decline button clicked', () => {
    const onDeclineZap = jest.fn();
    render(<ActionBar isPlayerTurn={true} isPreZapTurn={true} onZap={() => {}} onDeclineZap={onDeclineZap} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /decline/i }));
    expect(onDeclineZap).toHaveBeenCalledTimes(1);
  });

  test('shows a Zap Hint button during the zap decision', () => {
    render(<ActionBar isPlayerTurn={true} isPreZapTurn={true} onZap={() => {}} onDeclineZap={() => {}} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    expect(screen.getByRole('button', { name: /zap hint/i })).toBeInTheDocument();
  });

  test('calls onHint when Zap Hint button clicked', () => {
    const onHint = jest.fn();
    render(<ActionBar isPlayerTurn={true} isPreZapTurn={true} onZap={() => {}} onDeclineZap={() => {}} onHit={() => {}} onStand={() => {}} onHint={onHint} />);
    fireEvent.click(screen.getByRole('button', { name: /zap hint/i }));
    expect(onHint).toHaveBeenCalledTimes(1);
  });

  test('normal Hit/Stand row shown when isPreZapTurn=false', () => {
    render(<ActionBar isPlayerTurn={true} isPreZapTurn={false} onHit={() => {}} onStand={() => {}} onHint={() => {}} />);
    expect(screen.getByRole('button', { name: /hit/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^zap$/i })).not.toBeInTheDocument();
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
