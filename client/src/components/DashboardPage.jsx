import { Link } from 'react-router-dom';
import { useDashboardMetrics } from '../hooks/useDashboardMetrics';
import { formatRelativeTime, formatUptime } from '../utils/formatTime';
import { HealthPanel } from './HealthPanel';
import { ActivityPanel } from './ActivityPanel';
import { PlayerStatsPanel } from './PlayerStatsPanel';

function EnvironmentBadge({ environment }) {
  if (!environment) return null;
  return (
    <span style={{
      fontSize: '0.75rem', padding: '0.15rem 0.55rem', borderRadius: '10px',
      background: '#1a3a5c', color: '#90caf9',
    }}>
      {environment.charAt(0).toUpperCase() + environment.slice(1)}
    </span>
  );
}

function QuickStat({ label, value }) {
  return (
    <div style={{ marginBottom: '0.75rem' }}>
      <div style={{ fontSize: '1.3rem', fontWeight: 'bold', color: '#e8e8e8' }}>{value}</div>
      <div style={{ fontSize: '0.72rem', color: '#888' }}>{label}</div>
    </div>
  );
}

export function DashboardPage() {
  const { metrics, isLoading, lastUpdatedAt, connected } = useDashboardMetrics();

  if (isLoading || !metrics) {
    return (
      <div style={{ padding: '1.5rem', maxWidth: '400px', margin: '3rem auto', textAlign: 'center' }}>
        <h2>Blackjack Dashboard</h2>
        <p style={{ color: '#aaa' }}>Loading metrics…</p>
      </div>
    );
  }

  const { health, activity, players } = metrics;

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1000px', margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <h2 style={{ margin: 0 }}>Blackjack Dashboard</h2>
          <EnvironmentBadge environment={health?.environment} />
        </div>
        <Link to="/" style={{ color: '#90caf9', fontSize: '0.85rem', textDecoration: 'none' }}>
          ← Back to Game
        </Link>
      </div>

      <HealthPanel health={health} />

      <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem', flexWrap: 'wrap' }}>
        <div style={{ flex: '3 1 320px' }}>
          <ActivityPanel activity={activity} />
        </div>
        <div style={{
          flex: '2 1 200px', padding: '1rem', background: '#111c2c',
          border: '1px solid #22334a', borderRadius: '8px',
        }}>
          <QuickStat label="Current active players" value={activity?.currentActivePlayers ?? 0} />
          <QuickStat label="Total rounds all time" value={activity?.totalRoundsAllTime ?? 0} />
          <QuickStat label="Server uptime" value={formatUptime(health?.uptime)} />
        </div>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <PlayerStatsPanel players={players} />
      </div>

      <div style={{
        marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem',
        fontSize: '0.75rem', color: '#888',
      }}>
        <span
          data-testid="live-indicator-dot"
          className={connected ? 'pulse-dot' : ''}
          style={{
            width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0,
            background: connected ? '#4caf50' : '#666',
          }}
        />
        {connected
          ? <span>Last updated: {formatRelativeTime(lastUpdatedAt)}</span>
          : <span>Reconnecting…</span>}
      </div>
    </div>
  );
}
