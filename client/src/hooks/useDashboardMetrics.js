import { useState, useEffect, useCallback } from 'react';
import { useWebSocket } from './useWebSocket';
import { WS_URL, API_URL } from '../config';

export function useDashboardMetrics() {
  const [metrics, setMetrics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const { connected, setListener } = useWebSocket(WS_URL);

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/metrics`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setMetrics(data);
      setLastUpdatedAt(new Date());
    } catch (_err) {
      // Leave any previously-loaded metrics in place; a stale dashboard beats a blank one.
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchMetrics(); }, [fetchMetrics]);

  useEffect(() => {
    setListener((msg) => {
      if (msg.event === 'METRICS_UPDATE') {
        setMetrics(prev => ({ ...prev, ...msg.payload }));
        setLastUpdatedAt(new Date());
      }
    });
  }, [setListener]);

  return { metrics, isLoading, lastUpdatedAt, connected };
}
