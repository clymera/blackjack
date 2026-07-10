import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { HealthPanel } from '../components/HealthPanel';

function makeHealth(overrides = {}) {
  return {
    uptime: 189420, // 2d 4h 37m
    memoryUsedMB: 45.2,
    memoryTotalMB: 64.0,
    activeConnections: 3,
    environment: 'production',
    serverVersion: '1.0.0',
    lastRestartAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('HealthPanel', () => {
  test('renders nothing when health is null', () => {
    const { container } = render(<HealthPanel health={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('shows green status when memory usage is below 90%', () => {
    render(<HealthPanel health={makeHealth({ memoryUsedMB: 50, memoryTotalMB: 100 })} />);
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByTestId('health-status-dot')).toHaveStyle({ background: '#4caf50' });
  });

  test('shows red status when memory usage is at or above 90%', () => {
    render(<HealthPanel health={makeHealth({ memoryUsedMB: 95, memoryTotalMB: 100 })} />);
    expect(screen.getByText('Degraded')).toBeInTheDocument();
    expect(screen.getByTestId('health-status-dot')).toHaveStyle({ background: '#f44336' });
  });

  test('formats uptime correctly for days/hours/minutes', () => {
    render(<HealthPanel health={makeHealth({ uptime: 189420 })} />); // 2*86400 + 4*3600 + 37*60
    expect(screen.getByText(/Uptime: 2d 4h 37m/)).toBeInTheDocument();
  });

  test('formats uptime correctly for hours/minutes only', () => {
    render(<HealthPanel health={makeHealth({ uptime: 3 * 3600 + 5 * 60 })} />);
    expect(screen.getByText(/Uptime: 3h 5m/)).toBeInTheDocument();
  });

  test('formats uptime correctly for minutes/seconds only', () => {
    render(<HealthPanel health={makeHealth({ uptime: 9 * 60 + 12 })} />);
    expect(screen.getByText(/Uptime: 9m 12s/)).toBeInTheDocument();
  });

  test('formats uptime under a minute as seconds', () => {
    render(<HealthPanel health={makeHealth({ uptime: 42 })} />);
    expect(screen.getByText(/Uptime: 42s/)).toBeInTheDocument();
  });

  test('renders the correct connection count', () => {
    render(<HealthPanel health={makeHealth({ activeConnections: 7 })} />);
    expect(screen.getByText('7 connected')).toBeInTheDocument();
  });

  test('renders the environment badge with capitalized label', () => {
    render(<HealthPanel health={makeHealth({ environment: 'staging' })} />);
    expect(screen.getByText('Staging')).toBeInTheDocument();
  });

  test('renders memory usage as used / total MB', () => {
    render(<HealthPanel health={makeHealth({ memoryUsedMB: 45.2, memoryTotalMB: 64 })} />);
    expect(screen.getByText(/45\.2 \/ 64\.0 MB/)).toBeInTheDocument();
  });

  test('renders the server version', () => {
    render(<HealthPanel health={makeHealth({ serverVersion: '1.2.3' })} />);
    expect(screen.getByText(/v1\.2\.3/)).toBeInTheDocument();
  });

  test('renders "just now" for a very recent restart', () => {
    render(<HealthPanel health={makeHealth({ lastRestartAt: new Date().toISOString() })} />);
    expect(screen.getByText(/Last restart just now/)).toBeInTheDocument();
  });

  test('renders relative days for an older restart', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    render(<HealthPanel health={makeHealth({ lastRestartAt: threeDaysAgo })} />);
    expect(screen.getByText(/Last restart 3 days ago/)).toBeInTheDocument();
  });
});
