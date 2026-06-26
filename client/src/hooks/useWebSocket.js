import { useState, useEffect, useRef, useCallback } from 'react';

export function useWebSocket(url) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef(null);
  const listenerRef = useRef(null);
  const reconnectTimer = useRef(null);
  const onConnectRef = useRef(null);

  const connect = useCallback(() => {
    const socket = new WebSocket(url);
    wsRef.current = socket;

    socket.onopen = () => {
      setConnected(true);
      onConnectRef.current?.();
    };

    socket.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        listenerRef.current?.(msg);
      } catch (_err) {
        // ignore non-JSON frames
      }
    };

    socket.onclose = () => {
      setConnected(false);
      reconnectTimer.current = setTimeout(connect, 2000);
    };
  }, [url]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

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
