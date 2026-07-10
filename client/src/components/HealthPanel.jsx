const DEGRADED_THRESHOLD = 0.9;

function formatUptime(totalSeconds) {
  const secs = Math.max(0, Math.floor(totalSeconds || 0));
  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const seconds = secs % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function formatRelativeTime(isoString) {
  if (!isoString) return 'unknown';
  const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diffSec < 60) return 'just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;

  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
}

function PeopleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function HealthPanel({ health }) {
  if (!health) return null;

  const { uptime, memoryUsedMB, memoryTotalMB, activeConnections, environment, serverVersion, lastRestartAt } = health;

  const memRatio = memoryTotalMB > 0 ? memoryUsedMB / memoryTotalMB : 0;
  const isDegraded = memRatio > DEGRADED_THRESHOLD;
  const memPct = Math.min(100, memRatio * 100);

  return (
    <div style={{ padding: '1rem', background: '#111c2c', border: '1px solid #22334a', borderRadius: '8px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span
          data-testid="health-status-dot"
          style={{
            width: '10px', height: '10px', borderRadius: '50%', flexShrink: 0,
            background: isDegraded ? '#f44336' : '#4caf50',
          }}
        />
        <span style={{ fontWeight: 'bold' }}>{isDegraded ? 'Degraded' : 'Online'}</span>
        <span style={{
          marginLeft: 'auto', fontSize: '0.75rem', padding: '0.15rem 0.55rem',
          borderRadius: '10px', background: '#1a3a5c', color: '#90caf9',
        }}>
          {environment ? environment.charAt(0).toUpperCase() + environment.slice(1) : 'Unknown'}
        </span>
      </div>

      <div style={{ marginTop: '0.75rem', fontSize: '0.85rem', color: '#ccc' }}>
        Uptime: {formatUptime(uptime)}
      </div>

      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ fontSize: '0.8rem', color: '#aaa' }}>
          Memory: {memoryUsedMB.toFixed(1)} / {memoryTotalMB.toFixed(1)} MB
        </div>
        <div style={{ width: '100%', height: '6px', background: '#444', borderRadius: '3px', marginTop: '4px' }}>
          <div style={{
            width: `${memPct}%`, height: '100%', borderRadius: '3px', transition: 'width 0.3s',
            background: isDegraded ? '#c44' : '#4a4',
          }} />
        </div>
      </div>

      <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: '#ccc' }}>
        <PeopleIcon />
        <span>{activeConnections} connected</span>
      </div>

      <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#888' }}>
        v{serverVersion} · Last restart {formatRelativeTime(lastRestartAt)}
      </div>
    </div>
  );
}
