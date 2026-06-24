import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { Leaderboard } from '../components/Leaderboard';

function makePlayer(overrides = {}) {
  return {
    seat: 1,
    name: 'Alice',
    chipBalance: 400,
    totalBought: 500,
    hands: [{ bet: 100 }],
    ...overrides,
  };
}

const PLAYING_PHASE = 'PLAYING';
const RESULT_PHASE  = 'ROUND_RESULT';

describe('Leaderboard — basic rendering', () => {
  test('renders an entry for each player', () => {
    const players = [
      makePlayer({ seat: 1, name: 'Alice' }),
      makePlayer({ seat: 2, name: 'Bob', chipBalance: 800, totalBought: 1000 }),
    ];
    render(<Leaderboard players={players} activeSeat={1} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.getAllByTestId('leaderboard-entry')).toHaveLength(2);
  });

  test('shows player name with "(you)" for local seat', () => {
    render(<Leaderboard players={[makePlayer()]} activeSeat={null} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.getByText(/Alice.*\(you\)/)).toBeInTheDocument();
  });

  test('does not show "(you)" for other players', () => {
    render(<Leaderboard players={[makePlayer({ seat: 2, name: 'Bob' })]} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.queryByText(/\(you\)/)).not.toBeInTheDocument();
  });

  test('shows totalBought stat', () => {
    render(<Leaderboard players={[makePlayer({ totalBought: 500 })]} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.getByTestId('stat-bought')).toHaveTextContent('500');
  });

  test('shows chip balance as bank', () => {
    render(<Leaderboard players={[makePlayer({ chipBalance: 350 })]} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.getByTestId('stat-bank')).toHaveTextContent('350');
  });

  test('returns null when players list is empty', () => {
    const { container } = render(<Leaderboard players={[]} localSeat={1} phase={PLAYING_PHASE} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Leaderboard — bets during PLAYING', () => {
  test('shows single bet from hands array', () => {
    const player = makePlayer({ hands: [{ bet: 150 }] });
    render(<Leaderboard players={[player]} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.getByTestId('stat-bet')).toHaveTextContent('150');
  });

  test('shows per-hand bets after split (two hands)', () => {
    const player = makePlayer({ hands: [{ bet: 100 }, { bet: 100 }] });
    render(<Leaderboard players={[player]} localSeat={1} phase={PLAYING_PHASE} />);
    const betEls = screen.getAllByTestId('stat-bet');
    expect(betEls).toHaveLength(2);
    expect(betEls[0]).toHaveTextContent('100');
    expect(betEls[1]).toHaveTextContent('100');
  });

  test('shows no bet row when bet is 0 (between rounds)', () => {
    const player = makePlayer({ hands: [{ bet: 0 }] });
    render(<Leaderboard players={[player]} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.queryByTestId('stat-bet')).not.toBeInTheDocument();
  });

  test('shows doubled bet correctly', () => {
    const player = makePlayer({ hands: [{ bet: 200 }] });
    render(<Leaderboard players={[player]} localSeat={1} phase={PLAYING_PHASE} />);
    expect(screen.getByTestId('stat-bet')).toHaveTextContent('200');
  });
});

describe('Leaderboard — bets during ROUND_RESULT', () => {
  const roundResult = {
    outcomes: [{
      seat: 1,
      handResults: [
        { outcome: 'lose', playerScore: 15, bet: 200 },
        { outcome: 'lose', playerScore: 18, bet: 100 },
      ],
    }],
  };

  test('uses roundResult bets (not zeroed game-state bets) after settlement', () => {
    // game-state hands have bet: 0 (already settled), roundResult has correct amounts
    const player = makePlayer({ hands: [{ bet: 0 }, { bet: 0 }] });
    render(
      <Leaderboard
        players={[player]}
        localSeat={1}
        phase={RESULT_PHASE}
        roundResult={roundResult}
      />
    );
    const betEls = screen.getAllByTestId('stat-bet');
    expect(betEls).toHaveLength(2);
    expect(betEls[0]).toHaveTextContent('200');
    expect(betEls[1]).toHaveTextContent('100');
  });

  test('shows bets from roundResult for a single-hand result', () => {
    const singleResult = {
      outcomes: [{ seat: 1, handResults: [{ outcome: 'win', playerScore: 20, bet: 75 }] }],
    };
    const player = makePlayer({ hands: [{ bet: 0 }] });
    render(
      <Leaderboard
        players={[player]}
        localSeat={1}
        phase={RESULT_PHASE}
        roundResult={singleResult}
      />
    );
    expect(screen.getByTestId('stat-bet')).toHaveTextContent('75');
  });

  test('shows no bets when roundResult has no outcomes for this seat', () => {
    const player = makePlayer({ seat: 2, hands: [{ bet: 0 }] });
    render(
      <Leaderboard
        players={[player]}
        localSeat={2}
        phase={RESULT_PHASE}
        roundResult={roundResult}  // only has seat 1
      />
    );
    expect(screen.queryByTestId('stat-bet')).not.toBeInTheDocument();
  });
});

describe('Leaderboard — BETTING phase hides bets', () => {
  test('shows no bets during BETTING even when hands have non-zero bets', () => {
    // After a split the player still has two hands in state; those bets are stale
    const player = makePlayer({ hands: [{ bet: 100 }, { bet: 100 }] });
    render(<Leaderboard players={[player]} localSeat={1} phase="BETTING" />);
    expect(screen.queryByTestId('stat-bet')).not.toBeInTheDocument();
  });

  test('shows no bets during BETTING even with a roundResult present', () => {
    const roundResult = {
      outcomes: [{ seat: 1, handResults: [{ outcome: 'win', playerScore: 20, bet: 100 }] }],
    };
    const player = makePlayer({ hands: [{ bet: 0 }] });
    render(
      <Leaderboard
        players={[player]}
        localSeat={1}
        phase="BETTING"
        roundResult={roundResult}
      />
    );
    expect(screen.queryByTestId('stat-bet')).not.toBeInTheDocument();
  });

  test('still shows bought and bank during BETTING', () => {
    const player = makePlayer({ totalBought: 500, chipBalance: 300 });
    render(<Leaderboard players={[player]} localSeat={1} phase="BETTING" />);
    expect(screen.getByTestId('stat-bought')).toHaveTextContent('500');
    expect(screen.getByTestId('stat-bank')).toHaveTextContent('300');
  });
});

describe('Leaderboard — active turn indicator', () => {
  test('shows ▶ for the active seat', () => {
    const players = [
      makePlayer({ seat: 1, name: 'Alice' }),
      makePlayer({ seat: 2, name: 'Bob' }),
    ];
    render(<Leaderboard players={players} activeSeat={2} localSeat={1} phase={PLAYING_PHASE} />);
    // Only one ▶ should appear
    expect(screen.getAllByText('▶')).toHaveLength(1);
  });
});

describe('Leaderboard — mobile layout', () => {
  test('renders an entry for each player in mobile mode', () => {
    const players = [
      makePlayer({ seat: 1, name: 'Alice' }),
      makePlayer({ seat: 2, name: 'Bob', chipBalance: 800, totalBought: 1000 }),
    ];
    render(
      <Leaderboard players={players} activeSeat={1} localSeat={1} phase={PLAYING_PHASE} isMobile={true} />
    );
    expect(screen.getAllByTestId('leaderboard-entry')).toHaveLength(2);
  });

  test('shows chip balance in mobile mode', () => {
    render(
      <Leaderboard players={[makePlayer({ chipBalance: 350 })]} localSeat={1} phase={PLAYING_PHASE} isMobile={true} />
    );
    expect(screen.getByTestId('stat-bank')).toHaveTextContent('350');
  });

  test('shows bet in mobile mode during PLAYING', () => {
    const player = makePlayer({ hands: [{ bet: 75 }] });
    render(
      <Leaderboard players={[player]} localSeat={1} phase={PLAYING_PHASE} isMobile={true} />
    );
    expect(screen.getByTestId('stat-bet')).toHaveTextContent('75');
  });

  test('shows "(you)" for local player in mobile mode', () => {
    render(
      <Leaderboard players={[makePlayer()]} activeSeat={null} localSeat={1} phase={PLAYING_PHASE} isMobile={true} />
    );
    expect(screen.getByText(/Alice.*\(you\)/)).toBeInTheDocument();
  });

  test('returns null when players list is empty in mobile mode', () => {
    const { container } = render(
      <Leaderboard players={[]} localSeat={1} phase={PLAYING_PHASE} isMobile={true} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
