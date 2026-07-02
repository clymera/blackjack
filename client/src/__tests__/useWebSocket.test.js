import { renderHook, act } from '@testing-library/react';
import { useWebSocket } from '../hooks/useWebSocket';

class MockWebSocket {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.CONNECTING;
    this.sent = [];
    MockWebSocket.instances.push(this);
  }

  send(data) { this.sent.push(data); }

  close() {
    if (this.readyState === MockWebSocket.CLOSED) return;
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }

  open() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  receive(msg) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}
MockWebSocket.CONNECTING = 0;
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSING = 2;
MockWebSocket.CLOSED = 3;

function setVisibility(state) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

function latestSocket() {
  return MockWebSocket.instances[MockWebSocket.instances.length - 1];
}

beforeEach(() => {
  jest.useFakeTimers();
  MockWebSocket.instances = [];
  global.WebSocket = MockWebSocket;
  setVisibility('visible');
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useWebSocket', () => {
  test('connects on mount and reports connected once open', () => {
    const { result } = renderHook(() => useWebSocket('ws://test'));
    expect(result.current.connected).toBe(false);

    act(() => { latestSocket().open(); });
    expect(result.current.connected).toBe(true);
  });

  test('sendMessage writes a JSON ACTION frame when the socket is open', () => {
    const { result } = renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });

    act(() => { result.current.sendMessage('HIT', { foo: 'bar' }); });

    expect(JSON.parse(latestSocket().sent[0])).toEqual({
      type: 'ACTION', event: 'HIT', payload: { foo: 'bar' },
    });
  });

  test('sendMessage is a no-op when the socket is not open', () => {
    const { result } = renderHook(() => useWebSocket('ws://test'));
    // never opened
    act(() => { result.current.sendMessage('HIT'); });
    expect(latestSocket().sent).toHaveLength(0);
  });

  test('reconnects automatically after the socket closes', () => {
    renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });
    expect(MockWebSocket.instances).toHaveLength(1);

    act(() => { latestSocket().close(); });
    act(() => { jest.advanceTimersByTime(2000); });

    expect(MockWebSocket.instances).toHaveLength(2);
  });

  test('non-PONG messages are forwarded to the registered listener', () => {
    const { result } = renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });

    const listener = jest.fn();
    act(() => { result.current.setListener(listener); });
    act(() => { latestSocket().receive({ event: 'GAME_STATE', payload: { phase: 'PLAYING' } }); });

    expect(listener).toHaveBeenCalledWith({ event: 'GAME_STATE', payload: { phase: 'PLAYING' } });
  });

  test('PONG messages are swallowed and never reach the listener', () => {
    const { result } = renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });

    const listener = jest.fn();
    act(() => { result.current.setListener(listener); });
    act(() => { latestSocket().receive({ event: 'PONG', payload: {} }); });

    expect(listener).not.toHaveBeenCalled();
  });

  test('regaining visibility pings an open socket and reconnects if no PONG arrives', () => {
    renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });
    const zombie = latestSocket();

    setVisibility('hidden');
    setVisibility('visible');

    expect(JSON.parse(zombie.sent[0])).toEqual({ type: 'ACTION', event: 'PING' });
    expect(zombie.readyState).toBe(MockWebSocket.OPEN);

    // No PONG arrives within the heartbeat window — the zombie socket is
    // force-closed, which triggers the normal reconnect flow.
    act(() => { jest.advanceTimersByTime(5000); });
    expect(zombie.readyState).toBe(MockWebSocket.CLOSED);

    act(() => { jest.advanceTimersByTime(2000); });
    expect(MockWebSocket.instances).toHaveLength(2);
  });

  test('regaining visibility does not force-close a socket that answers the PING', () => {
    renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });
    const socket = latestSocket();

    setVisibility('hidden');
    setVisibility('visible');
    expect(socket.sent).toHaveLength(1);

    act(() => { socket.receive({ event: 'PONG', payload: {} }); });
    act(() => { jest.advanceTimersByTime(5000); });

    expect(socket.readyState).toBe(MockWebSocket.OPEN);
    expect(MockWebSocket.instances).toHaveLength(1);
  });

  test('visibility change is a no-op while the socket is not open', () => {
    renderHook(() => useWebSocket('ws://test'));
    const socket = latestSocket();
    expect(socket.readyState).toBe(MockWebSocket.CONNECTING);

    setVisibility('hidden');
    setVisibility('visible');

    expect(socket.sent).toHaveLength(0);
  });

  test('periodically pings the socket even when the tab never changes visibility', () => {
    renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });
    const socket = latestSocket();

    expect(socket.sent).toHaveLength(0);
    act(() => { jest.advanceTimersByTime(10000); });

    expect(JSON.parse(socket.sent[0])).toEqual({ type: 'ACTION', event: 'PING' });
  });

  test('reconnects a connection that dies silently with no visibility change and no response', () => {
    renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });
    const zombie = latestSocket();

    // Connection dies at the network level (e.g. carrier NAT timeout) without
    // ever firing onclose and without the tab ever being backgrounded.
    act(() => { jest.advanceTimersByTime(10000); }); // periodic ping fires
    expect(zombie.sent).toHaveLength(1);

    act(() => { jest.advanceTimersByTime(5000); }); // no PONG — force-close
    expect(zombie.readyState).toBe(MockWebSocket.CLOSED);

    act(() => { jest.advanceTimersByTime(2000); }); // reconnect timer
    expect(MockWebSocket.instances).toHaveLength(2);
  });

  test('a message arriving in response to the periodic ping keeps the connection alive', () => {
    renderHook(() => useWebSocket('ws://test'));
    act(() => { latestSocket().open(); });
    const socket = latestSocket();

    act(() => { jest.advanceTimersByTime(10000); });
    expect(socket.sent).toHaveLength(1);

    act(() => { socket.receive({ event: 'PONG', payload: {} }); });
    act(() => { jest.advanceTimersByTime(5000); });

    expect(socket.readyState).toBe(MockWebSocket.OPEN);
    expect(MockWebSocket.instances).toHaveLength(1);
  });
});
