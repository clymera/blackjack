import { useDashboardMetrics } from '../hooks/useDashboardMetrics';

export function DashboardPage() {
  const { metrics, isLoading } = useDashboardMetrics();

  if (isLoading || !metrics) {
    return (
      <div style={{ padding: '1.5rem', maxWidth: '400px', margin: '3rem auto', textAlign: 'center' }}>
        <h2>Blackjack Dashboard</h2>
        <p style={{ color: '#aaa' }}>Loading metrics…</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '1.5rem' }}>
      <h2>Blackjack Dashboard</h2>
      <p style={{ color: '#aaa' }}>Metrics loaded — panels coming soon.</p>
    </div>
  );
}
