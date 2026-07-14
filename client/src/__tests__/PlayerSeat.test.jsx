import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { PlayerSeat } from '../components/PlayerSeat';

function makePlayer(overrides = {}) {
  return {
    seat: 1,
    name: 'Alice',
    cards: [
      { suit: 'hearts', rank: 'K' },
      { suit: 'spades', rank: '9' },
    ],
    score: 19,
    status: 'playing',
    ...overrides,
  };
}

describe('PlayerSeat — rendering', () => {
  test('renders player name and score', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByTestId('score-badge')).toHaveTextContent('19');
  });

  test('renders the correct number of cards', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} />);
    expect(screen.getAllByTestId('card')).toHaveLength(2);
  });

  test('shows "(you)" label when isLocal=true', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={true} />);
    expect(screen.getByText(/you/i)).toBeInTheDocument();
  });

  test('does not show "(you)" label when isLocal=false', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} />);
    expect(screen.queryByText(/you/i)).not.toBeInTheDocument();
  });
});

describe('PlayerSeat — status badges', () => {
  test('shows Bust badge for bust status', () => {
    render(<PlayerSeat player={makePlayer({ status: 'bust' })} isActive={false} isLocal={false} />);
    expect(screen.getByTestId('status-badge-bust')).toHaveTextContent('Bust');
  });

  test('shows Blackjack badge for blackjack status', () => {
    render(<PlayerSeat player={makePlayer({ status: 'blackjack', score: 21 })} isActive={false} isLocal={false} />);
    expect(screen.getByTestId('status-badge-blackjack')).toHaveTextContent('Blackjack');
  });

  test('shows Standing badge for standing status', () => {
    render(<PlayerSeat player={makePlayer({ status: 'standing' })} isActive={false} isLocal={false} />);
    expect(screen.getByTestId('status-badge-standing')).toHaveTextContent('Standing');
  });

  test('shows no status badge for playing status', () => {
    render(<PlayerSeat player={makePlayer({ status: 'playing' })} isActive={false} isLocal={false} />);
    expect(screen.queryByTestId(/status-badge/)).not.toBeInTheDocument();
  });
});

describe('PlayerSeat — split hands', () => {
  function makeSplitPlayer(activeHandIndex = 0) {
    return {
      seat: 1,
      name: 'Alice',
      cards: [{ suit: 'hearts', rank: '8' }, { suit: 'spades', rank: '8' }],
      score: 16,
      status: 'playing',
      activeHandIndex,
      hands: [
        { cards: [{ suit: 'hearts', rank: '8' }, { suit: 'clubs', rank: '3' }], score: 11, bet: 50, status: 'playing' },
        { cards: [{ suit: 'spades', rank: '8' }, { suit: 'diamonds', rank: '5' }], score: 13, bet: 50, status: 'standing' },
      ],
    };
  }

  test('renders two sets of cards for a split player', () => {
    render(<PlayerSeat player={makeSplitPlayer()} isActive={true} isLocal={false} />);
    expect(screen.getAllByTestId('card')).toHaveLength(4); // 2 cards per hand
  });

  test('shows standing badge on the second hand when it is standing', () => {
    render(<PlayerSeat player={makeSplitPlayer(0)} isActive={true} isLocal={false} />);
    expect(screen.getByTestId('status-badge-standing')).toBeInTheDocument();
  });

  test('shows active indicator (▶) on the active hand', () => {
    render(<PlayerSeat player={makeSplitPlayer(0)} isActive={true} isLocal={false} />);
    expect(screen.getByText('▶')).toBeInTheDocument();
  });
});

describe('PlayerSeat — active highlight', () => {
  test('applies active border style when isActive=true', () => {
    render(<PlayerSeat player={makePlayer()} isActive={true} isLocal={false} />);
    const seat = screen.getByTestId('player-seat');
    expect(seat).toHaveStyle({ borderColor: '#3d8b3d' });
  });

  test('applies inactive border style when isActive=false', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} />);
    const seat = screen.getByTestId('player-seat');
    expect(seat).toHaveStyle({ borderColor: '#2a2a3e' });
  });
});

describe('PlayerSeat — inactivity and disconnect badges', () => {
  test('shows disconnected badge when isDisconnected=true', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} isDisconnected={true} />);
    expect(screen.getByText('disconnected')).toBeInTheDocument();
  });

  test('does not show disconnected badge when isDisconnected=false', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} isDisconnected={false} />);
    expect(screen.queryByText('disconnected')).not.toBeInTheDocument();
  });

  test('shows inactive badge when player.isInactive=true and not disconnected', () => {
    render(<PlayerSeat player={makePlayer({ isInactive: true })} isActive={false} isLocal={false} isDisconnected={false} />);
    expect(screen.getByText('inactive')).toBeInTheDocument();
  });

  test('does not show inactive badge when isDisconnected=true (disconnected takes precedence visually)', () => {
    render(<PlayerSeat player={makePlayer({ isInactive: true })} isActive={false} isLocal={false} isDisconnected={true} />);
    expect(screen.queryByText('inactive')).not.toBeInTheDocument();
    expect(screen.getByText('disconnected')).toBeInTheDocument();
  });
});

describe('PlayerSeat — IdleHoldCountdown', () => {
  test('shows idle hold countdown when player is inactive and idleHoldDeadline is set', () => {
    const deadline = Date.now() + 4 * 60 * 1000 + 30 * 1000; // 4m 30s
    render(<PlayerSeat player={makePlayer({ isInactive: true, idleHoldDeadline: deadline })} isActive={false} isLocal={false} isDisconnected={false} />);
    expect(screen.getByText('inactive')).toBeInTheDocument();
    expect(screen.getByText(/\d+m \d+s|\d+s/)).toBeInTheDocument();
  });

  test('does not show idle hold countdown when player is not inactive', () => {
    const deadline = Date.now() + 5 * 60 * 1000;
    render(<PlayerSeat player={makePlayer({ isInactive: false, idleHoldDeadline: deadline })} isActive={false} isLocal={false} isDisconnected={false} />);
    expect(screen.queryByText(/\d+m \d+s|\d+s/)).not.toBeInTheDocument();
  });

  test('does not show idle hold countdown when player is disconnected', () => {
    const deadline = Date.now() + 5 * 60 * 1000;
    render(<PlayerSeat player={makePlayer({ isInactive: true, idleHoldDeadline: deadline })} isActive={false} isLocal={false} isDisconnected={true} />);
    expect(screen.queryByText('inactive')).not.toBeInTheDocument();
  });

  test('does not show idle hold countdown when idleHoldDeadline is null', () => {
    render(<PlayerSeat player={makePlayer({ isInactive: true, idleHoldDeadline: null })} isActive={false} isLocal={false} isDisconnected={false} />);
    expect(screen.getByText('inactive')).toBeInTheDocument();
    // No countdown shown without a deadline
    expect(screen.queryByText(/\d+m \d+s/)).not.toBeInTheDocument();
  });
});

describe('PlayerSeat — Zappit zapped badge', () => {
  test('shows zapped badge when player.zapped=true', () => {
    render(<PlayerSeat player={makePlayer({ zapped: true })} isActive={false} isLocal={false} />);
    expect(screen.getByText('zapped')).toBeInTheDocument();
  });

  test('does not show zapped badge when player.zapped=false', () => {
    render(<PlayerSeat player={makePlayer({ zapped: false })} isActive={false} isLocal={false} />);
    expect(screen.queryByText('zapped')).not.toBeInTheDocument();
  });

  test('does not show zapped badge when player.zapped is absent (other variants)', () => {
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} />);
    expect(screen.queryByText('zapped')).not.toBeInTheDocument();
  });
});

describe('PlayerSeat — Zombie boxed badge', () => {
  test('shows Boxed badge when the hand is boxed (bust vs dealer 7-A)', () => {
    render(<PlayerSeat player={makePlayer({ status: 'bust', hands: [{ boxed: true }] })} isActive={false} isLocal={false} />);
    expect(screen.getByTestId('boxed-badge')).toHaveTextContent('Boxed');
  });

  test('does not show Boxed badge when boxed=false', () => {
    render(<PlayerSeat player={makePlayer({ status: 'bust', hands: [{ boxed: false }] })} isActive={false} isLocal={false} />);
    expect(screen.queryByTestId('boxed-badge')).not.toBeInTheDocument();
  });

  test('does not show Boxed badge when hands is absent (other variants)', () => {
    render(<PlayerSeat player={makePlayer({ status: 'bust' })} isActive={false} isLocal={false} />);
    expect(screen.queryByTestId('boxed-badge')).not.toBeInTheDocument();
  });

  test('shows Boxed badge on the correct split hand', () => {
    const player = {
      seat: 1, name: 'Alice',
      cards: [{ suit: 'hearts', rank: '8' }, { suit: 'spades', rank: '8' }],
      score: 16, status: 'playing', activeHandIndex: 1,
      hands: [
        { cards: [{ suit: 'hearts', rank: '8' }, { suit: 'clubs', rank: '10' }], score: 28, bet: 50, status: 'bust', boxed: true },
        { cards: [{ suit: 'spades', rank: '8' }, { suit: 'diamonds', rank: '5' }], score: 13, bet: 50, status: 'playing', boxed: false },
      ],
    };
    render(<PlayerSeat player={player} isActive={true} isLocal={false} />);
    expect(screen.getAllByTestId('boxed-badge')).toHaveLength(1);
  });
});

describe('PlayerSeat — TurnCountdown', () => {
  test('shows countdown seconds when isActive and turnDeadline provided', () => {
    const deadline = Date.now() + 20000;
    render(<PlayerSeat player={makePlayer()} isActive={true} isLocal={false} turnDeadline={deadline} />);
    expect(screen.getByText(/^\d+s$/)).toBeInTheDocument();
  });

  test('does not show countdown when turnDeadline is null', () => {
    render(<PlayerSeat player={makePlayer()} isActive={true} isLocal={false} turnDeadline={null} />);
    expect(screen.queryByText(/^\d+s$/)).not.toBeInTheDocument();
  });

  test('does not show countdown when not the active player', () => {
    const deadline = Date.now() + 20000;
    render(<PlayerSeat player={makePlayer()} isActive={false} isLocal={false} turnDeadline={deadline} />);
    expect(screen.queryByText(/^\d+s$/)).not.toBeInTheDocument();
  });
});
