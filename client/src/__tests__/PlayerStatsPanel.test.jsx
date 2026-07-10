import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayerStatsPanel } from '../components/PlayerStatsPanel';

function makePlayer(overrides = {}) {
  return {
    name: 'Alice',
    totalHands: 20,
    wins: 10,
    losses: 8,
    pushes: 2,
    winRate: 50,
    blackjacksHit: 2,
    strategyAccuracy: 90,
    favoriteVariant: 'standard',
    lastSeenAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('PlayerStatsPanel', () => {
  test('renders correct number of rows from mock data', () => {
    const players = [
      makePlayer({ name: 'Alice', winRate: 50 }),
      makePlayer({ name: 'Bob', winRate: 60 }),
      makePlayer({ name: 'Carol', winRate: 40 }),
    ];
    render(<PlayerStatsPanel players={players} />);
    expect(screen.getAllByTestId('player-row')).toHaveLength(3);
  });

  test('sorts by win rate descending by default', () => {
    const players = [
      makePlayer({ name: 'Alice', winRate: 50 }),
      makePlayer({ name: 'Bob', winRate: 60 }),
      makePlayer({ name: 'Carol', winRate: 40 }),
    ];
    render(<PlayerStatsPanel players={players} />);
    const rows = screen.getAllByTestId('player-row');
    expect(rows[0]).toHaveTextContent('Bob');
    expect(rows[1]).toHaveTextContent('Alice');
    expect(rows[2]).toHaveTextContent('Carol');
  });

  test('sorting by win rate works correctly — clicking the header reverses order', () => {
    const players = [
      makePlayer({ name: 'Alice', winRate: 50 }),
      makePlayer({ name: 'Bob', winRate: 60 }),
      makePlayer({ name: 'Carol', winRate: 40 }),
    ];
    render(<PlayerStatsPanel players={players} />);

    // Default: descending (Bob, Alice, Carol). Click once -> ascending.
    fireEvent.click(screen.getByText(/Win Rate/));
    let rows = screen.getAllByTestId('player-row');
    expect(rows[0]).toHaveTextContent('Carol');
    expect(rows[1]).toHaveTextContent('Alice');
    expect(rows[2]).toHaveTextContent('Bob');

    // Click again -> back to descending.
    fireEvent.click(screen.getByText(/Win Rate/));
    rows = screen.getAllByTestId('player-row');
    expect(rows[0]).toHaveTextContent('Bob');
  });

  test('search filters rows by name', () => {
    const players = [
      makePlayer({ name: 'Alice' }),
      makePlayer({ name: 'Bob' }),
      makePlayer({ name: 'Alicia' }),
    ];
    render(<PlayerStatsPanel players={players} />);

    fireEvent.change(screen.getByLabelText('Search players'), { target: { value: 'ali' } });
    const rows = screen.getAllByTestId('player-row');
    expect(rows).toHaveLength(2);
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Alicia')).toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });

  test('players with fewer than 5 hands are excluded', () => {
    const players = [
      makePlayer({ name: 'Rookie', totalHands: 4 }),
      makePlayer({ name: 'Veteran', totalHands: 5 }),
    ];
    render(<PlayerStatsPanel players={players} />);
    expect(screen.getByText('Veteran')).toBeInTheDocument();
    expect(screen.queryByText('Rookie')).not.toBeInTheDocument();
  });

  test('shows a message when no players match', () => {
    render(<PlayerStatsPanel players={[]} />);
    expect(screen.getByText('No players found.')).toBeInTheDocument();
  });

  describe('strategy accuracy color coding', () => {
    test('green for 90%', () => {
      render(<PlayerStatsPanel players={[makePlayer({ strategyAccuracy: 90 })]} />);
      expect(screen.getByTestId('accuracy-cell')).toHaveStyle({ color: '#4caf50' });
    });

    test('yellow for 75%', () => {
      render(<PlayerStatsPanel players={[makePlayer({ strategyAccuracy: 75 })]} />);
      expect(screen.getByTestId('accuracy-cell')).toHaveStyle({ color: '#e0a030' });
    });

    test('red for 60%', () => {
      render(<PlayerStatsPanel players={[makePlayer({ strategyAccuracy: 60 })]} />);
      expect(screen.getByTestId('accuracy-cell')).toHaveStyle({ color: '#f44336' });
    });
  });

  test('clicking a row expands a detail card with win/loss/push and accuracy breakdown', () => {
    render(<PlayerStatsPanel players={[makePlayer()]} />);
    expect(screen.queryByText('Win / Loss / Push')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('player-row'));
    expect(screen.getByText('Win / Loss / Push')).toBeInTheDocument();
    expect(screen.getByText('Decision Accuracy')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('player-row'));
    expect(screen.queryByText('Win / Loss / Push')).not.toBeInTheDocument();
  });

  test('renders the favorite variant with a friendly label', () => {
    render(<PlayerStatsPanel players={[makePlayer({ favoriteVariant: 'down-under' })]} />);
    expect(screen.getByText('Down Under')).toBeInTheDocument();
  });
});
