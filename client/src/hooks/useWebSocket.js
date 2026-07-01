import { useState, useEffect, useRef, useCallback } from 'react';

// Mobile connections can die silently — readyState stays OPEN but the
// underlying socket is gone (network handover, carrier NAT timeout, tab
// backgrounding) — with no onclose ever firing. A periodic app-level
// ping/pong catches this even if the tab is never backgrounded, and a
// visibilitychange check catches it immediately on resume.
const HEARTBEAT_INTERVAL_MS = 10000;
const HEARTBEAT_TIMEOUT_MS = 5000;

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

  // Ping the socket and force-close it if nothing comes back in time —
  // the existing onclose handler then reconnects and rejoins automatically.
  const checkConnection = useCallback(() => {
    const socket = wsRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    clearTimeout(heartbeatTimer.current);
    socket.send(JSON.stringify({ type: 'ACTION', event: 'PING' }));
    heartbeatTimer.current = setTimeout(() => socket.close(), HEARTBEAT_TIMEOUT_MS);
  }, []);

  // Run the check on a recurring interval so a connection that dies silently
  // (network handover, carrier NAT timeout) is caught even if the tab is
  // never backgrounded, plus immediately whenever the tab regains visibility
  // for faster recovery right after resuming.
  useEffect(() => {
    const interval = setInterval(checkConnection, HEARTBEAT_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkConnection();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [checkConnection]);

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
