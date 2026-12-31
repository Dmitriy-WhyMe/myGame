import { useCallback, useEffect, useRef, useState } from 'react';
import { wsService } from '@/services/wsService';
import useSpyViewStore from '@/store/useSpyViewStore';

const MAX_AGE_MS = 4000; // the server sends a full game snapshot every second

type TrainingBudget = { gold?: number; people?: number };
type BudgetSnapshot = TrainingBudget & { scope: string; receivedAt: number };

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : undefined;

const readBalance = (value: unknown): number | undefined => {
  const count = typeof value === 'number' ? value : asRecord(value)?.count;
  return typeof count === 'number' && Number.isFinite(count) && count >= 0 && count <= Number.MAX_SAFE_INTEGER
    ? Math.floor(count) : undefined;
};

// Loading flags on the HUD can also be updated by packets without balances.
// A fresh full snapshot containing the actual selected building avoids treating
// an initial zero, a partial packet or a newly selected possession as a budget.
export default function useTrainingOrderBudget(
  buildingId: string | null,
  profileId: number | undefined,
  possessionId: number | undefined,
) {
  const isViewing = useSpyViewStore(state => state.isViewing);
  const scope = buildingId && profileId !== undefined && possessionId !== undefined && !isViewing
    ? `${profileId}:${possessionId}:${buildingId}` : undefined;
  const [snapshot, setSnapshot] = useState<BudgetSnapshot>();
  const latest = useRef<BudgetSnapshot | undefined>(undefined);

  const invalidate = useCallback(() => {
    latest.current = undefined;
    setSnapshot(undefined);
  }, []);

  const requestRefresh = useCallback(() => {
    invalidate();
    if (scope && wsService.getConnectionState() === 'connected') wsService.send('get-game-state');
  }, [invalidate, scope]);

  useEffect(() => {
    invalidate();
    if (!scope || !buildingId) return;
    let timer: number | undefined;
    const clearExpiry = () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
    const onGameUpdate = (payload: unknown) => {
      clearExpiry();
      const message = asRecord(payload);
      const game = asRecord(message?.data) ?? message;
      if (!game || !Array.isArray(game.buildings) || !game.buildings.some(building => asRecord(building)?.id === buildingId)
        || useSpyViewStore.getState().isViewing) {
        invalidate();
        return;
      }
      const resources = asRecord(game.resources);
      const people = asRecord(game.people);
      const next = { scope, receivedAt: Date.now(), gold: readBalance(resources?.gold), people: readBalance(people?.count) };
      latest.current = next;
      setSnapshot(next);
      timer = window.setTimeout(invalidate, MAX_AGE_MS);
    };
    const unsubscribe = wsService.on('game-update', onGameUpdate);
    const unsubscribeConnection = wsService.onConnectionChange(connected => {
      clearExpiry();
      invalidate();
      if (connected) wsService.send('get-game-state');
    });
    if (wsService.getConnectionState() === 'connected') wsService.send('get-game-state');
    return () => { clearExpiry(); unsubscribe(); unsubscribeConnection(); };
  }, [buildingId, scope, invalidate]);

  const fresh = useCallback((value: BudgetSnapshot | undefined): TrainingBudget | undefined =>
    value && value.scope === scope && Date.now() - value.receivedAt < MAX_AGE_MS
      && wsService.getConnectionState() === 'connected' && !useSpyViewStore.getState().isViewing ? value : undefined,
    [scope]);

  // Recheck synchronously at click time, in addition to the render-time state.
  const getFreshBudget = useCallback(() => fresh(latest.current), [fresh]);
  return { budget: fresh(snapshot), getFreshBudget, requestRefresh };
}
