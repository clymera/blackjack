import { Link } from 'react-router-dom';

export function AppHeader() {
  return (
    <nav style={{
      display: 'flex', justifyContent: 'flex-end', padding: '0.6rem 1rem',
      borderBottom: '1px solid #1c2e42',
    }}>
      <Link to="/dashboard" style={{ color: '#90caf9', fontSize: '0.85rem', textDecoration: 'none' }}>
        Dashboard
      </Link>
    </nav>
  );
}
