import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../components/DashboardPage';
import { useDashboardMetrics } from '../hooks/useDashboardMetrics';

jest.mock('../hooks/useDashboardMetrics', () => ({
  useDashboardMetrics: jest.fn(),
}));

function makeMetrics(overrides = {}) {
  return {
    health: {
      uptime: 120,
      memoryUsedMB: 40,
      memoryTotalMB: 80,
      activeConnections: 1,
      environment: 'development',
      serverVersion: '1.0.0',
      lastRestartAt: new Date().toISOString(),
    },
    activity: {
      totalRoundsAllTime: 10,
      totalRoundsToday: 2,
      handsPerHour: 1,
      hourlyRoundCounts: new Array(12).fill(0),
      peakConcurrentPlayers: 3,
      currentActivePlayers: 2,
      averageRoundDuration: 30,
      variantBreakdown: {},
    },
    players: [],
    ...overrides,
  };
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>
  );
}

describe('DashboardPage', () => {
  test('renders without crashing when metrics is null (loading)', () => {
    useDashboardMetrics.mockReturnValue({ metrics: null, isLoading: true, lastUpdatedAt: null, connected: false });

    renderDashboard();

    expect(screen.getByText(/loading metrics/i)).toBeInTheDocument();
  });

  test('renders all three panels', () => {
    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics(),
      isLoading: false,
      lastUpdatedAt: new Date(),
      connected: true,
    });

    renderDashboard();

    expect(screen.getByText('Online')).toBeInTheDocument(); // HealthPanel
    expect(screen.getByText('Total rounds')).toBeInTheDocument(); // ActivityPanel
    expect(screen.getByText('Player Stats')).toBeInTheDocument(); // PlayerStatsPanel
  });

  test('shows the quick stats sidebar', () => {
    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics(),
      isLoading: false,
      lastUpdatedAt: new Date(),
      connected: true,
    });

    renderDashboard();

    expect(screen.getByText('Current active players')).toBeInTheDocument();
    expect(screen.getByText('Server uptime')).toBeInTheDocument();
  });

  test('shows "Last updated" with a live pulsing dot when connected', () => {
    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics(),
      isLoading: false,
      lastUpdatedAt: new Date(),
      connected: true,
    });

    renderDashboard();

    expect(screen.getByText(/Last updated:/)).toBeInTheDocument();
    expect(screen.queryByText('Reconnecting…')).not.toBeInTheDocument();
    expect(screen.getByTestId('live-indicator-dot')).toHaveClass('pulse-dot');
  });

  test('shows "Reconnecting…" when WebSocket is disconnected', () => {
    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics(),
      isLoading: false,
      lastUpdatedAt: new Date(),
      connected: false,
    });

    renderDashboard();

    expect(screen.getByText('Reconnecting…')).toBeInTheDocument();
    expect(screen.queryByText(/Last updated:/)).not.toBeInTheDocument();
    expect(screen.getByTestId('live-indicator-dot')).not.toHaveClass('pulse-dot');
  });

  test('"Last updated" timestamp updates when METRICS_UPDATE received', () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics(),
      isLoading: false,
      lastUpdatedAt: fiveMinutesAgo,
      connected: true,
    });
    const { rerender } = renderDashboard();
    expect(screen.getByText('Last updated: 5 minutes ago')).toBeInTheDocument();

    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics(),
      isLoading: false,
      lastUpdatedAt: new Date(),
      connected: true,
    });
    rerender(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Last updated: just now')).toBeInTheDocument();
  });

  test('Back to game link navigates to /', () => {
    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics(),
      isLoading: false,
      lastUpdatedAt: new Date(),
      connected: true,
    });

    renderDashboard();

    const link = screen.getByText(/back to game/i);
    expect(link).toHaveAttribute('href', '/');
  });

  test('renders the environment badge in the page header', () => {
    useDashboardMetrics.mockReturnValue({
      metrics: makeMetrics({ health: { ...makeMetrics().health, environment: 'staging' } }),
      isLoading: false,
      lastUpdatedAt: new Date(),
      connected: true,
    });

    renderDashboard();

    expect(screen.getAllByText('Staging').length).toBeGreaterThan(0);
  });
});
