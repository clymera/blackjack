import { useDashboardMetrics } from '../hooks/useDashboardMetrics';
import { HealthPanel } from './HealthPanel';
import { ActivityPanel } from './ActivityPanel';
import { PlayerStatsPanel } from './PlayerStatsPanel';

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
    <div style={{ padding: '1.5rem', maxWidth: '900px', margin: '0 auto' }}>
      <h2>Blackjack Dashboard</h2>
      <HealthPanel health={metrics.health} />
      <div style={{ marginTop: '1rem' }}>
        <ActivityPanel activity={metrics.activity} />
      </div>
      <div style={{ marginTop: '1rem' }}>
        <PlayerStatsPanel players={metrics.players} />
      </div>
    </div>
  );
}
