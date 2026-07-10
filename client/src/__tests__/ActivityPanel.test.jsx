import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ActivityPanel } from '../components/ActivityPanel';

function makeActivity(overrides = {}) {
  return {
    totalRoundsAllTime: 1420,
    totalRoundsToday: 38,
    handsPerHour: 12,
    hourlyRoundCounts: [1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 6, 12],
    peakConcurrentPlayers: 6,
    currentActivePlayers: 3,
    averageRoundDuration: 47,
    variantBreakdown: { standard: 980, 'down-under': 312, 'double-down-madness': 128 },
    ...overrides,
  };
}

describe('ActivityPanel', () => {
  test('renders nothing when activity is null', () => {
    const { container } = render(<ActivityPanel activity={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('renders all stat labels', () => {
    render(<ActivityPanel activity={makeActivity()} />);
    expect(screen.getByText('Total rounds')).toBeInTheDocument();
    expect(screen.getByText('Rounds today')).toBeInTheDocument();
    expect(screen.getByText('Active / peak players')).toBeInTheDocument();
    expect(screen.getByText('Avg round duration')).toBeInTheDocument();
    expect(screen.getByText(/Hands per hour/)).toBeInTheDocument();
    expect(screen.getByText('Variant breakdown')).toBeInTheDocument();
  });

  test('renders correct stat values', () => {
    render(<ActivityPanel activity={makeActivity()} />);
    expect(screen.getByText('1420')).toBeInTheDocument();
    expect(screen.getByText('38')).toBeInTheDocument();
    expect(screen.getByText('3 / 6 peak')).toBeInTheDocument();
    expect(screen.getByText('47s')).toBeInTheDocument();
  });

  test('variant breakdown chart renders one bar per variant', () => {
    const { container } = render(<ActivityPanel activity={makeActivity()} />);
    const bars = container.querySelectorAll('.recharts-bar-rectangle');
    expect(bars).toHaveLength(3);
    expect(screen.getByText('Standard')).toBeInTheDocument();
    expect(screen.getByText('Down Under')).toBeInTheDocument();
    expect(screen.getByText('Double Down Madness')).toBeInTheDocument();
  });

  test('variant breakdown labels show count and percentage', () => {
    render(<ActivityPanel activity={makeActivity()} />);
    expect(screen.getByText('980 (69%)')).toBeInTheDocument();
    expect(screen.getByText('312 (22%)')).toBeInTheDocument();
    expect(screen.getByText('128 (9%)')).toBeInTheDocument();
  });

  test('"0 rounds today" renders correctly (no divide-by-zero)', () => {
    render(<ActivityPanel activity={makeActivity({ totalRoundsToday: 0, totalRoundsAllTime: 0, variantBreakdown: {} })} />);
    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  test('omits the variant breakdown chart when there is no data', () => {
    render(<ActivityPanel activity={makeActivity({ variantBreakdown: {} })} />);
    expect(screen.queryByText('Variant breakdown')).not.toBeInTheDocument();
  });
});
