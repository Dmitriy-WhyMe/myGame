import { useEffect, useRef, useState } from 'react';
import { deleteReports, getReports, InboxAuthenticationError } from './inbox';
import type { BattleReport, DeleteReportsSelection, ReportCategory, ReportFilter } from './inbox';

type Feed = { rows?: BattleReport[]; levels?: number[]; error?: string; authRequired?: boolean };
const message = (error: unknown) => error instanceof Error && !(error instanceof TypeError)
  ? error.message : 'Не удалось связаться с сервисом.';

// Reports is keyed by owner and category. One in-flight read OR write per mounted feed.
// Check controller identity as well as abort: an old poll must not undo a successful delete.
export function useInboxFeed(category: ReportCategory, filter: ReportFilter | null) {
  const [feed, setFeed] = useState<Feed>({});
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      if (!active || read.current || write.current || document.hidden) return;
      const controller = new AbortController();
      read.current = controller;
      try {
        const snapshot = await getReports(category, controller.signal, filter);
        if (active && read.current === controller) setFeed(snapshot);
      } catch (error) {
        if (active && read.current === controller) setFeed({ error: message(error), authRequired: error instanceof InboxAuthenticationError });
      } finally {
        if (read.current === controller) read.current = null;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      read.current?.abort(); read.current = null;
      write.current?.abort(); write.current = null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [category, filter]);

  async function remove(selection: DeleteReportsSelection): Promise<boolean> {
    if (write.current) return false;
    const controller = new AbortController();
    write.current = controller;
    read.current?.abort(); read.current = null;
    setDeleting(true);
    setDeleteError('');
    try {
      const rows = await deleteReports(category, selection, controller.signal);
      if (write.current !== controller) return false;
      if (filter === null) {
        setFeed(current => ({ rows, levels: current.levels }));
      } else {
        // The mutation response is unfiltered. Never display it in a filtered feed.
        // Keep the write lock until the matching filtered snapshot has been requested.
        setFeed(current => ({ ...current, rows: current.rows?.filter(row => !('ids' in selection) || !selection.ids.includes(row.id)) }));
        try {
          const snapshot = await getReports(category, controller.signal, filter);
          if (write.current === controller) setFeed(snapshot);
        } catch (error) {
          if (write.current === controller) setFeed({ error: message(error), authRequired: error instanceof InboxAuthenticationError });
        }
      }
      return true;
    } catch (error) {
      if (write.current === controller) {
        if (error instanceof InboxAuthenticationError) setFeed({ error: message(error), authRequired: true });
        else setDeleteError(message(error));
      }
      return false;
    } finally {
      if (write.current === controller) { write.current = null; setDeleting(false); }
    }
  }
  return { ...feed, deleting, deleteError, remove };
}
