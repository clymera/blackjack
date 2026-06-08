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
