import { useEffect, useRef, useState } from 'react';
import { OrderRealtimeEvent } from '../types';
import { getAuthToken } from '../utils/api';

export type OrderRealtimeConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

interface UseOrderRealtimeOptions {
  enabled: boolean;
  onEvent: (event: OrderRealtimeEvent) => void;
  onReconnect?: () => void;
}

export function useOrderRealtime({ enabled, onEvent, onReconnect }: UseOrderRealtimeOptions) {
  const [connectionState, setConnectionState] = useState<OrderRealtimeConnectionState>('disconnected');
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);

  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setConnectionState('disconnected');
      return;
    }

    const token = getAuthToken();
    if (!token) {
      setConnectionState('disconnected');
      return;
    }

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const activeToken = getAuthToken();
      if (!activeToken) {
        setConnectionState('disconnected');
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/orders`;

      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');

      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (disposed || !ws) return;
        ws.send(JSON.stringify({ type: 'auth', token: activeToken }));
      };

      ws.onmessage = (msgEvent) => {
        if (disposed) return;
        try {
          const data = JSON.parse(String(msgEvent.data));
          if (data?.type === 'auth:ok') {
            const wasReconnect = hasConnectedOnceRef.current;
            hasConnectedOnceRef.current = true;
            attempt = 0;
            setConnectionState('connected');
            if (wasReconnect && onReconnectRef.current) {
              onReconnectRef.current();
            }
            return;
          }
          if (data?.type === 'auth:error') {
            setConnectionState('disconnected');
            ws?.close();
            return;
          }
          const isAdminEvent =
            data.type === 'staff:updated' ||
            data.type === 'administration:updated' ||
            data.type === 'product:updated' ||
            data.type === 'stock:updated' ||
            data.type === 'catalogue:updated';
          if (
            data &&
            typeof data.type === 'string' &&
            (isAdminEvent ||
              ((data.type.startsWith('order:') ||
                data.type.startsWith('payment:') ||
                data.type.startsWith('invoice:') ||
                data.type.startsWith('delivery:')) &&
                (data.order || data.invoice)))
          ) {
            setLastEventAt(data.timestamp || new Date().toISOString());
            onEventRef.current(data as OrderRealtimeEvent);
          }
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onclose = (ev) => {
        if (disposed) return;
        // 4001 = explicit auth rejection, do not spin-reconnect
        if (ev.code === 4001) {
          setConnectionState('disconnected');
          return;
        }
        scheduleReconnect();
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      attempt += 1;
      const delayMs = Math.min(15000, 1500 * Math.pow(1.6, Math.min(attempt - 1, 5)));
      setConnectionState('reconnecting');
      reconnectTimer = setTimeout(connect, delayMs);
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [enabled]);

  return { connectionState, lastEventAt };
}
