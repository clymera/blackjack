import { renderHook, act } from '@testing-library/react';
import { useDashboardMetrics } from '../hooks/useDashboardMetrics';

let capturedListener = null;
const mockSetListener = jest.fn((fn) => { capturedListener = fn; });

global.fetch = jest.fn();

jest.mock('../hooks/useWebSocket', () => ({
  useWebSocket: () => ({
    connected: true,
    sendMessage: jest.fn(),
    setListener: mockSetListener,
    setOnConnect: jest.fn(),
  }),
}));

function push(event, payload) {
  act(() => { capturedListener({ event, payload }); });
}

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
}

function makeMetrics(overrides = {}) {
  return {
    health: { uptime: 10, environment: 'development' },
    activity: { totalRoundsAllTime: 5, totalRoundsToday: 2 },
    players: [],
    ...overrides,
  };
}

beforeEach(() => {
  capturedListener = null;
  mockSetListener.mockClear();
  global.fetch.mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(makeMetrics()),
  });
});

describe('useDashboardMetrics', () => {
  test('initial fetch populates metrics state', async () => {
    const { result } = renderHook(() => useDashboardMetrics());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.metrics).toBeNull();

    await flush();

    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/metrics'));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.metrics).toEqual(makeMetrics());
    expect(result.current.lastUpdatedAt).toBeInstanceOf(Date);
  });

  test('METRICS_UPDATE event merges into state correctly', async () => {
    const { result } = renderHook(() => useDashboardMetrics());
    await flush();

    const updated = makeMetrics({ activity: { totalRoundsAllTime: 6, totalRoundsToday: 3 } });
    push('METRICS_UPDATE', updated);

    expect(result.current.metrics).toEqual(updated);
    expect(result.current.lastUpdatedAt).toBeInstanceOf(Date);
  });

  test('ignores unrelated WebSocket events', async () => {
    const { result } = renderHook(() => useDashboardMetrics());
    await flush();

    const before = result.current.metrics;
    push('GAME_STATE', { phase: 'PLAYING' });

    expect(result.current.metrics).toBe(before);
  });

  test('stops loading without crashing when the initial fetch fails', async () => {
    global.fetch.mockRejectedValueOnce(new Error('network down'));

    const { result } = renderHook(() => useDashboardMetrics());
    await flush();

    expect(result.current.isLoading).toBe(false);
    expect(result.current.metrics).toBeNull();
  });

  test('exposes the underlying WebSocket connected state', async () => {
    const { result } = renderHook(() => useDashboardMetrics());
    await flush();

    expect(result.current.connected).toBe(true);
  });
});
