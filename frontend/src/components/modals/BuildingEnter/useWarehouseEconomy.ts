import { useEffect, useRef, useState } from 'react';
import { wsService } from '@/services/wsService';
import { useAuthStore } from '@/store/stores';
import useSpyViewStore from '@/store/useSpyViewStore';
import { readEconomy, resources, type Allocation, type Economy } from './warehouseEconomy';

const maxAge = 5500;
export function useWarehouseEconomy(profileId: number, possessionId: number) {
  const [snapshot, setSnapshot] = useState<Economy | null>(null);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const newest = useRef(-Infinity);
  const latest = useRef<Economy | null>(null);
  const confirmedAt = useRef(-Infinity);
  const until = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const own = () => {
    const p = useAuthStore.getState().profile;
    return !useSpyViewStore.getState().isViewing && p?.id === profileId &&
      (p.possessions.find(v=>v.active) ?? p.possessions[0])?.id === possessionId;
  };
  useEffect(() => {
    let timer: number | undefined;
    const invalidate = () => { window.clearTimeout(timer); until.current = 0; setSnapshot(null); };
    const stop = wsService.on('game-update',(message: unknown) => {
      const body = message && typeof message === 'object' && 'data' in message ? message.data : message;
      const next = readEconomy(body,profileId,possessionId);
      if (!next || next.timestamp < newest.current) return;
      if (next.timestamp === confirmedAt.current && latest.current?.storageAllocation &&
        !Object.entries(latest.current.storageAllocation).every(([key,v]) => next.storageAllocation?.[key as keyof Allocation] === v)) return;
      newest.current = next.timestamp; latest.current = next;
      until.current = Date.now()+maxAge;
      window.clearTimeout(timer); timer = window.setTimeout(invalidate,maxAge);
      setSnapshot(next);
    });
    const connection = wsService.onConnectionChange(connected=>{
      invalidate(); newest.current = -Infinity; latest.current = null; confirmedAt.current = -Infinity;
      if (connected) wsService.send('get-game-state');
    });
    if (wsService.getConnectionState()==='connected') wsService.send('get-game-state');
    return ()=>{ stop(); connection(); window.clearTimeout(timer); until.current=0; pending.current?.abort(); };
  },[profileId,possessionId]);
  async function apply(allocation: Allocation) {
    if (pending.current || !own() || !snapshot || until.current <= Date.now() ||
        wsService.getConnectionState()!=='connected') return false;
    const controller = new AbortController(); pending.current=controller; setSaving(true); setError('');
    try {
      const res = await fetch('/api/inbox/storage-allocation', {
        method:'POST', credentials:'include', cache:'no-store',signal:controller.signal,
        headers:{'Content-Type':'application/json','X-Game-Profile-Id':String(profileId)},
        body: JSON.stringify({possessionId,allocation}),
      });
      if (res.status===401) throw Error('Чтобы изменить склад, войдите в игру снова.');
      if (res.status===409) throw Error('Активное владение изменилось. Откройте центральное здание заново.');
      if (!res.ok) throw Error('Не удалось сохранить распределение. Попробуйте ещё раз.');
      const payload = await res.json();
      const next = readEconomy(payload?.data,profileId,possessionId);
      if (!payload?.success || !next || !next.storageAllocation ||
        !Object.entries(allocation).every(([k,n])=>next.storageAllocation?.[k as keyof Allocation]===n))
        throw Error('Сервер не подтвердил распределение склада.');
      if (!own() || controller.signal.aborted) return false;
      if (next.timestamp < newest.current && !Object.entries(allocation).every(([k,n]) =>
        latest.current?.storageAllocation?.[k as keyof Allocation]===n)) {
        throw Error('Распределение уже изменилось. Проверьте доли и примените их ещё раз.');
      }
      if (next.timestamp >= newest.current && until.current > Date.now()) {
        // Allocation doesn't change production; the POST may omit the same-scope breakdown.
        if (!next.resourceProductionBreakdown && latest.current && resources.every(k =>
          latest.current?.resources[k].productionPerHour===next.resources[k].productionPerHour))
          next.resourceProductionBreakdown=latest.current.resourceProductionBreakdown;
        confirmedAt.current = next.timestamp; newest.current = next.timestamp; latest.current = next; setSnapshot(next);
      }
      return true;
    } catch (e) {
      if (!controller.signal.aborted && own()) setError(e instanceof Error ? e.message : 'Не удалось сохранить распределение.');
      return false;
    } finally { if (!controller.signal.aborted) setSaving(false); pending.current=null; }
  }
  return {snapshot,saving,error,clearError:()=>setError(''),apply};
}
