export interface LiveStreamEvent {
  id: string;
  type:
    | 'connected'
    | 'funnel:updated'
    | 'funnel:published'
    | 'share:opened'
    | 'share:review'
    | 'webhook:event'
    | 'alert:critical'
    | 'presence:update';
  ts: string;
  title?: string;
  message?: string;
  funnelId?: string;
  shareId?: string;
  nodeId?: string;
  meta?: Record<string, string | number | boolean>;
  editors?: Array<{ clientId: string; userName: string; updatedAt: number }>;
}

/**
 * Connects to the workspace Server-Sent Events stream with exponential backoff reconnect.
 * Never mounted inside PublicShareViewer.
 */
export function subscribeToRealtimeStream(
  onEvent: (event: LiveStreamEvent) => void,
): () => void {
  let closed = false;
  let source: EventSource | null = null;
  let retryTimer: number | null = null;
  let retryDelay = 1500;

  const connect = () => {
    if (closed) return;
    try {
      source = new EventSource('/api/v1/events/stream');
      source.onopen = () => {
        retryDelay = 1500;
      };
      source.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as LiveStreamEvent;
          if (parsed?.type && parsed.type !== 'connected') {
            onEvent(parsed);
          }
        } catch {
          // ignore malformed payload
        }
      };
      source.onerror = () => {
        source?.close();
        source = null;
        if (!closed) {
          retryTimer = window.setTimeout(connect, retryDelay);
          retryDelay = Math.min(20_000, Math.round(retryDelay * 1.6));
        }
      };
    } catch {
      if (!closed) {
        retryTimer = window.setTimeout(connect, retryDelay);
        retryDelay = Math.min(20_000, Math.round(retryDelay * 1.6));
      }
    }
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    source?.close();
  };
}
