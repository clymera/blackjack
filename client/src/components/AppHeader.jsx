import { useLocation } from 'react-router-dom';

export function AppHeader() {
  const location = useLocation();
  // DashboardPage has its own "← Back to Game" link, so skip the
  // self-referential "Dashboard" link while already there.
  if (location.pathname === '/dashboard') return null;

  return (
    <nav style={{
      display: 'flex', justifyContent: 'flex-end', padding: '0.6rem 1rem',
      borderBottom: '1px solid #1c2e42',
    }}>
      {/* Plain anchor + target="_blank", not a router Link: opening the dashboard
          in a new tab keeps the game's WebSocket connection (and any in-progress
          hand) alive in this tab instead of unmounting it via in-app navigation. */}
      <a
        href="/dashboard"
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: '#90caf9', fontSize: '0.85rem', textDecoration: 'none' }}
      >
        Dashboard ↗
      </a>
    </nav>
  );
}
