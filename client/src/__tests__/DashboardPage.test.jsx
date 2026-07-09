import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { DashboardPage } from '../components/DashboardPage';
import { useDashboardMetrics } from '../hooks/useDashboardMetrics';

jest.mock('../hooks/useDashboardMetrics', () => ({
  useDashboardMetrics: jest.fn(),
}));

describe('DashboardPage', () => {
  test('renders without crashing when metrics is null (loading)', () => {
    useDashboardMetrics.mockReturnValue({ metrics: null, isLoading: true, lastUpdatedAt: null });

    render(<DashboardPage />);

    expect(screen.getByText(/loading metrics/i)).toBeInTheDocument();
  });

  test('renders dashboard content once metrics has loaded', () => {
    useDashboardMetrics.mockReturnValue({
      metrics: { health: {}, activity: {}, players: [] },
      isLoading: false,
      lastUpdatedAt: new Date(),
    });

    render(<DashboardPage />);

    expect(screen.getByText(/blackjack dashboard/i)).toBeInTheDocument();
    expect(screen.queryByText(/loading metrics/i)).not.toBeInTheDocument();
  });
});
