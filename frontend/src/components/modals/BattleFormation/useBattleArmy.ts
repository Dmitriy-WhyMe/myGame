import { useEffect, useReducer, useRef } from 'react';
import { TROOP_CONFIG, type TroopType } from '@/components/shared/TroopCard/troopPresentation';
import { wsService } from '@/services/wsService';
import { useAuthStore } from '@/store/stores';
import useSpyViewStore from '@/store/useSpyViewStore';

type Counts = Record<TroopType, number>;
const zero: Counts = { porter: 0, warrior: 0, horseman: 0, archer: 0, flying: 0 };
const MAX_AGE_MS = 5000; // A healthy socket pushes a full snapshot every second.
const record = (value: unknown) =>
  value !== null && typeof value === 'object' ? value as Record<string, unknown> : undefined;

type Capacities = Partial<Record<TroopType, number | null>>;

function readArmy(buildings: unknown[]) {
  const capacities: Capacities = {};
  const counts = { ...zero };
  for (const building of buildings) {
    const troop = record(record(building)?.combatUnits);
    if (!troop || typeof troop.unitType !== 'string' || !Object.prototype.hasOwnProperty.call(zero, troop.unitType)) continue;
    const type = troop.unitType as TroopType;
    if (typeof troop.alive !== 'number' || !Number.isSafeInteger(troop.alive) || troop.alive < 0) return;
    // All camps of a type share the player's science rank. Do not invent a
    // value when the snapshot has missing or inconsistent stats.
    if (troop.alive > 0) {
      const raw = record(troop.stats)?.capacity;
      const value = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : null;
      capacities[type] = capacities[type] === undefined || capacities[type] === value ? value : null;
    }
    counts[type] += troop.alive;
    if (!Number.isSafeInteger(counts[type])) return;
  }
  return { available: counts, capacities };
}

const clamp = (value: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : 0;
const clampAll = (selected: Counts, available: Counts): Counts =>
  Object.fromEntries(TROOP_CONFIG.map(({ id }) => [id, clamp(selected[id], available[id])])) as Counts;

type State = { scope: string | null; available: Counts; capacities: Capacities; selected: Counts };
type Action =
  | { type: 'reset' }
  | { type: 'snapshot'; scope: string; available: Counts; capacities: Capacities }
  | { type: 'count'; scope: string | null; unit: TroopType; value: number }
  | { type: 'all' | 'none'; scope: string | null };
const empty: State = { scope: null, available: zero, capacities: {}, selected: zero };

function reduce(state: State, action: Action): State {
  if (action.type === 'reset') return empty;
  if (action.type === 'snapshot') {
    return { scope: action.scope, available: action.available, capacities: action.capacities,
      selected: action.scope === state.scope ? clampAll(state.selected, action.available) : zero };
  }
  if (!action.scope || action.scope !== state.scope) return state;
  if (action.type === 'count') return { ...state, selected: {
    ...state.selected, [action.unit]: clamp(action.value, state.available[action.unit]),
  } };
  return { ...state, selected: action.type === 'all' ? { ...state.available } : zero };
}

// The map has no city header, so its general-purpose building-store subscriber
// is not mounted here. Subscribe only while this form is open.
export function useBattleArmy(profileId: number | undefined, possessionId: number | undefined) {
  const isViewing = useSpyViewStore(s => s.isViewing);
  const scope = !isViewing && profileId !== undefined && possessionId !== undefined
    ? `${profileId}:${possessionId}` : null;
  const [state, dispatch] = useReducer(reduce, empty);
  const latest = useRef<{ scope: string; counts: Counts; receivedAt: number } | null>(null);
  useEffect(() => {
    dispatch({ type: 'reset' });
    latest.current = null;
    if (!scope) return;
    let expiry: number | undefined;
    let newestTime = -Infinity;
    const invalidate = () => {
      window.clearTimeout(expiry);
      latest.current = null;
      dispatch({ type: 'reset' });
    };
    const stop = wsService.on('game-update', (message: unknown) => {
      const envelope = record(message);
      const data = record(envelope?.data) ?? envelope;
      if (!data || !Array.isArray(data.buildings) || data.profileId !== profileId ||
        data.possessionId !== possessionId || useSpyViewStore.getState().isViewing) return;
      if (typeof data.timestamp === 'number' && data.timestamp < newestTime) return;
      const army = readArmy(data.buildings);
      if (!army) return;
      const { available } = army;
      if (typeof data.timestamp === 'number' && Number.isFinite(data.timestamp)) newestTime = data.timestamp;
      latest.current = { scope, counts: available, receivedAt: Date.now() };
      dispatch({ type: 'snapshot', scope, ...army });
      window.clearTimeout(expiry);
      expiry = window.setTimeout(invalidate, MAX_AGE_MS);
    });
    const onConnection = wsService.onConnectionChange(connected => {
      newestTime = -Infinity;
      invalidate();
      if (connected) wsService.send('get-game-state');
    });
    if (wsService.getConnectionState() === 'connected') wsService.send('get-game-state');
    return () => { stop(); onConnection(); window.clearTimeout(expiry); latest.current = null; };
  }, [scope, profileId, possessionId]);

  const ready = scope !== null && state.scope === scope;
  let capacity: number | null = ready ? 0 : null;
  for (const { id } of TROOP_CONFIG) {
    if (capacity === null || state.selected[id] === 0) continue;
    const perUnit = state.capacities[id];
    capacity = perUnit == null ? null : capacity + state.selected[id] * perUnit;
    if (!Number.isSafeInteger(capacity)) capacity = null;
  }
  const getSendCounts = () => {
    const snapshot = latest.current;
    const profile = useAuthStore.getState().profile;
    const origin = profile?.possessions?.find(p => p.active) ?? profile?.possessions?.[0];
    if (!ready || !snapshot || snapshot.scope !== scope || profile?.id !== profileId || origin?.id !== possessionId
      || useSpyViewStore.getState().isViewing || wsService.getConnectionState() !== 'connected'
      || Date.now() - snapshot.receivedAt >= MAX_AGE_MS) return;
    return clampAll(state.selected, snapshot.counts);
  };
  return {
    ready, capacity, available: ready ? state.available : zero, selectedCounts: ready ? state.selected : zero,
    changeCount: (unit: TroopType, value: string | number) => dispatch({ type: 'count', scope, unit, value: Number(value) }),
    selectAll: () => dispatch({ type: 'all', scope }),
    clearSelection: () => dispatch({ type: 'none', scope }),
    getSendCounts,
  };
}
