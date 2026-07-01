import { useState, useEffect, useRef, useCallback } from 'react';

// How long to wait for a PONG after pinging a socket that looks OPEN before
// treating it as dead (mobile browsers can leave a WebSocket in this
// "zombie" state — readyState still OPEN but no longer delivering data —
// after the tab is backgrounded and later resumed).
const HEARTBEAT_TIMEOUT_MS = 4000;

export function useWebSocket(url) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef(null);
  const listenerRef = useRef(null);
  const reconnectTimer = useRef(null);
  const heartbeatTimer = useRef(null);
  const onConnectRef = useRef(null);

  const connect = useCallback(() => {
    clearTimeout(reconnectTimer.current);
    const socket = new WebSocket(url);
    wsRef.current = socket;

    socket.onopen = () => {
      setConnected(true);
      onConnectRef.current?.();
    };

    socket.onmessage = (e) => {
      clearTimeout(heartbeatTimer.current);
      try {
        const msg = JSON.parse(e.data);
        if (msg.event === 'PONG') return;
        listenerRef.current?.(msg);
      } catch (_err) {
        // ignore non-JSON frames
      }
    };

    socket.onclose = () => {
      setConnected(false);
      clearTimeout(heartbeatTimer.current);
      reconnectTimer.current = setTimeout(connect, 2000);
    };
  }, [url]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      clearTimeout(heartbeatTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  // When the tab regains visibility (e.g. returning from another app on
  // mobile), the underlying socket may be a zombie: readyState still OPEN,
  // but the OS silently dropped the connection while backgrounded. Ping it
  // and force a reconnect if nothing comes back in time.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const socket = wsRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      clearTimeout(heartbeatTimer.current);
      socket.send(JSON.stringify({ type: 'ACTION', event: 'PING' }));
      heartbeatTimer.current = setTimeout(() => socket.close(), HEARTBEAT_TIMEOUT_MS);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const sendMessage = useCallback((event, payload = {}) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'ACTION', event, payload }));
    }
  }, []);

  const setListener = useCallback((fn) => {
    listenerRef.current = fn;
  }, []);

  const setOnConnect = useCallback((fn) => {
    onConnectRef.current = fn;
  }, []);

  return { connected, sendMessage, setListener, setOnConnect };
}
