import { useMemo, useState } from 'react';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import useMissionsStore from '@/store/useMissionsStore';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';
import styles from './BattleFormation.module.sass';

const titles: Record<string, string> = {
  porter: 'Носильщики', warrior: 'Воины', horseman: 'Всадники',
  archer: 'Лучники', flying: 'Летающие',
};

const BattleFormation = ({ target }: { target: ICircularMenuContent }) => {
  const profile = useAuthStore((state) => state.profile);
  const buildings = useBuildingsStore((state) => state.buildings);
  const setBuildings = useBuildingsStore((state) => state.setBuildings);
  const setMissions = useMissionsStore((state) => state.setMissions);
  const closeModal = useModalStore((state) => state.closeModal);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [speedMode, setSpeedMode] = useState('fast');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const available = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const building of buildings) {
      const units = building.combatUnits;
      if (units?.alive && titles[units.unitType]) {
        counts[units.unitType] = (counts[units.unitType] ?? 0) + units.alive;
      }
    }
    return counts;
  }, [buildings]);

  const changeCount = (type: string, value: string) => {
    const count = Number(value);
    setSelected((current) => ({
      ...current,
      [type]: Number.isFinite(count)
        ? Math.max(0, Math.min(available[type], Math.floor(count))) : 0,
    }));
  };

  const attack = async () => {
    const hasPlayerTarget = Boolean(target.targetProfileId && target.targetPossessionId);
    if (!profile?.id || (!hasPlayerTarget && !target.targetMonsterId) || sending) return;
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/game/battle/attack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          ...(target.targetMonsterId
            ? { targetMonsterId: target.targetMonsterId }
            : {
                targetProfileId: target.targetProfileId,
                targetPossessionId: target.targetPossessionId,
              }),
          units: selected,
          speedMode,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        setError(payload?.error ?? 'Не удалось отправить армию');
        return;
      }
      if (Array.isArray(payload.data?.buildings)) setBuildings(payload.data.buildings);
      if (Array.isArray(payload.data?.missions)) setMissions(payload.data.missions);
      closeModal();
    } catch {
      setError('Не удалось связаться с сервером');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.battle}>
      <p className={styles.target}>Цель: {target.targetPossessionTitle ?? 'Владение'} · {target.targetOwnerLogin}</p>
      <h2>Выберите отряды</h2>
      <label className={styles.unit}>
        <span>Скорость похода</span>
        <select value={speedMode} onChange={(event) => setSpeedMode(event.target.value)} disabled={sending}>
          <option value="slow">Медленно</option>
          <option value="normal">Обычно</option>
          <option value="fast">Быстро</option>
          <option value="veryFast">Очень быстро</option>
        </select>
      </label>
      {Object.entries(available).length === 0 && <p>Нет доступных боевых юнитов</p>}
      {Object.entries(available).map(([type, count]) => (
        <label className={styles.unit} key={type}>
          <span>{titles[type]} · доступно {count}</span>
          <input
            type="number" min="0" max={count} value={selected[type] ?? 0}
            onChange={(event) => changeCount(type, event.target.value)}
            disabled={sending}
          />
        </label>
      ))}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <footer className={styles.actions}>
        <Button type="small" onClick={() => setSelected({ ...available })}
          disabled={sending || Object.keys(available).length === 0}>
          Отправить всех
        </Button>
        <Button type="small" tone="success" onClick={attack}
          disabled={sending || Object.values(selected).every((count) => count <= 0)}>
          {sending ? 'Отправка...' : 'Атаковать'}
        </Button>
        <Button type="small" onClick={closeModal} disabled={sending}>Отмена</Button>
      </footer>
    </div>
  );
};

export default BattleFormation;
