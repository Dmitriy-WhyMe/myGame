import { useEffect, useState } from 'react';
import { InboxAuthenticationError } from './inbox';

// Poll only while mounted and visible. Abort before switching feeds; never overlap polls.
export function useInboxFeed<T>(load: (signal: AbortSignal) => Promise<T[]>): { rows?: T[]; error?: string; authRequired?: boolean } {
  const [snapshot, setSnapshot] = useState<{
    source: typeof load; rows?: T[]; error?: string; authRequired?: boolean;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const rows = await load(controller.signal);
        if (!controller.signal.aborted) setSnapshot({ source: load, rows });
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = error instanceof Error && !(error instanceof TypeError) ? error.message : 'Не удалось связаться с сервисом.';
          // Never keep a previously authenticated report list after a failed request.
          setSnapshot({ source: load, error: message, authRequired: error instanceof InboxAuthenticationError });
        }
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);
  return snapshot?.source === load ? snapshot : {};
}
