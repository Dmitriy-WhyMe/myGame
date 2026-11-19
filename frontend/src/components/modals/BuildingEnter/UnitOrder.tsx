import { useCallback, useEffect, useMemo, useState } from 'react';
import { Backpack, Coins, Heart, Minus, Plus, ScrollText, Shield, Swords, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button/Button';
import { wsService } from '@/services/wsService';
import type { PlayerProfile } from '@/types/PlayerProfileTypes';
import styles from './BuildingEnterModal.module.sass';

type UnitFields = {
  alive: string;
  training: string;
  nextReadyAt: string;
};

type UnitOrderProps = {
  profile: PlayerProfile | null;
  buildingId: string | null;
  maxUnits: number;
  maxOrderCount?: number;
  unlimitedUnits?: boolean;
  trainingTimeSec?: number;
  aliveUnits: number;
  trainingUnits: number;
  trainingReadyAt: number;
  unitStateKey: string;
  fields: UnitFields;
  orderEndpoint: string;
  unitTitle: string;
  imageUrl: string;
  trainingCost?: {
    gold: number;
    people: number;
  };
  stats?: {
    attack: number;
    defense: number;
    health: number;
    capacity?: number;
  };
};

const readNumberField = (source: unknown, field: string) => {
  if (!source || typeof source !== 'object') return 0;
  const value = (source as Record<string, unknown>)[field];
  return typeof value === 'number' ? value : 0;
};

const UnitOrder = ({
  profile,
  buildingId,
  maxUnits,
  maxOrderCount,
  unlimitedUnits = false,
  trainingTimeSec = 30,
  aliveUnits,
  trainingUnits,
  trainingReadyAt,
  unitStateKey,
  fields,
  orderEndpoint,
  unitTitle,
  imageUrl,
  trainingCost,
  stats,
}: UnitOrderProps) => {
  const [count, setCount] = useState('1');
  const [currentAliveUnits, setCurrentAliveUnits] = useState(aliveUnits);
  const [currentTrainingUnits, setCurrentTrainingUnits] = useState(trainingUnits);
  const [currentTrainingReadyAt, setCurrentTrainingReadyAt] =
    useState(trainingReadyAt);
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState('');
  const effectiveTrainingCost = trainingCost ?? { gold: 1000, people: 100 };

  useEffect(() => {
    setCurrentAliveUnits(aliveUnits);
    setCurrentTrainingUnits(trainingUnits);
    setCurrentTrainingReadyAt(trainingReadyAt);
  }, [aliveUnits, trainingUnits, trainingReadyAt]);

  useEffect(() => {
    if (!buildingId) return;

    const unsubscribe = wsService.on('game-update', (data: unknown) => {
      if (!data || typeof data !== 'object' || !('buildings' in data)) return;

      const buildings = (data as { buildings?: unknown }).buildings;
      if (!Array.isArray(buildings)) return;

      const updatedBuilding = buildings.find(
        (building) =>
          Boolean(building) &&
          typeof building === 'object' &&
          'id' in building &&
          (building as { id?: unknown }).id === buildingId,
      );

      if (!updatedBuilding || typeof updatedBuilding !== 'object') return;

      const unitState = (updatedBuilding as Record<string, unknown>)[unitStateKey];
      if (!unitState) return;

      setCurrentAliveUnits(readNumberField(unitState, fields.alive));
      setCurrentTrainingUnits(readNumberField(unitState, fields.training));
      setCurrentTrainingReadyAt(readNumberField(unitState, fields.nextReadyAt));
    });

    return unsubscribe;
  }, [buildingId, fields.alive, fields.nextReadyAt, fields.training, unitStateKey]);

  const freeSlots = unlimitedUnits
    ? Math.max(
        0,
        (maxOrderCount ?? Number.MAX_SAFE_INTEGER) - currentTrainingUnits,
      )
    : Math.max(0, maxUnits - currentAliveUnits - currentTrainingUnits);
  const orderLimit = Math.min(freeSlots, maxOrderCount ?? freeSlots);

  const changeCount = (delta: number) => {
    setCount((current) => {
      const next = Math.max(1, Math.min(orderLimit || 1, Number(current || 1) + delta));
      return String(next);
    });
  };

  const parsedCount = useMemo(() => {
    const n = Number(count);
    return Number.isFinite(n) ? n : 0;
  }, [count]);

  const onOrder = useCallback(async () => {
    setErrorText('');

    const profileId = profile?.id;

    if (!profileId) return setErrorText('Не найден profileId');
    if (!buildingId) return setErrorText('Не найден buildingId');

    if (!Number.isInteger(parsedCount) || parsedCount <= 0) {
      return setErrorText('Укажите целое количество больше 0');
    }

    if (parsedCount > orderLimit) {
      return setErrorText(`За один заказ доступно: ${orderLimit}`);
    }

    try {
      setIsLoading(true);

      const res = await fetch(orderEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId,
          buildingId,
          count: parsedCount,
        }),
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        const message =
          payload && typeof payload === 'object' && 'error' in payload
            ? String((payload as { error?: unknown }).error)
            : '';
        throw new Error(message || `Ошибка запроса: ${res.status}`);
      }

      const payload = await res.json().catch(() => null);
      const nextUnitState = payload?.data?.building?.[unitStateKey];

      setCount('1');

      if (nextUnitState) {
        setCurrentAliveUnits(readNumberField(nextUnitState, fields.alive));
        setCurrentTrainingUnits(readNumberField(nextUnitState, fields.training));
        setCurrentTrainingReadyAt(readNumberField(nextUnitState, fields.nextReadyAt));
      }
    } catch (e) {
      setErrorText(e instanceof Error ? e.message : 'Неизвестная ошибка');
    } finally {
      setIsLoading(false);
    }
  }, [
    profile?.id,
    buildingId,
    parsedCount,
    orderLimit,
    orderEndpoint,
    unitStateKey,
    fields.alive,
    fields.training,
    fields.nextReadyAt,
  ]);

  return (
    <div className={styles.ResearcherBlock}>
      <div className={styles.ResearcherBlock__section}>
        <div className={styles.ResearcherBlock__img}>
          <img src={imageUrl} alt="" loading="lazy" />
          <span>{unitTitle}</span>
          {!unlimitedUnits && <p>{`${currentAliveUnits}/${maxUnits}`}</p>}
        </div>

        <div className={styles.ResearcherBlock__info}>
          <div className={styles.ResearcherBlock__heading}>
            <div>
              <span>Тренировка отряда</span>
              <h3>{unitTitle}</h3>
            </div>
            <span className={styles.ResearcherBlock__level}>I уровень</span>
          </div>

          <div className={styles.ResearcherBlock__order}>
            <label htmlFor={`unit-count-${unitStateKey}`}>Количество</label>
            <div className={styles.ResearcherBlock__quantity}>
              <Button
                className={styles.ResearcherBlock__quantityButton}
                onClick={() => changeCount(-1)}
                disabled={isLoading || parsedCount <= 1}
                aria-label="Уменьшить количество"
              >
                <Minus size={15} />
              </Button>
              <input
                id={`unit-count-${unitStateKey}`}
                type="number"
                min={1}
                max={orderLimit}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                disabled={isLoading}
              />
              <Button
                className={styles.ResearcherBlock__quantityButton}
                onClick={() => changeCount(1)}
                disabled={isLoading || parsedCount >= orderLimit}
                aria-label="Увеличить количество"
              >
                <Plus size={15} />
              </Button>
            </div>
            <Button
              type="small"
              tone="success"
              className={styles.ResearcherBlock__orderButton}
              onClick={onOrder}
              disabled={isLoading || orderLimit === 0}
            >
              {isLoading ? '...' : 'Заказать'} <span aria-hidden="true">↗</span>
            </Button>
          </div>

          <div className={styles.ResearcherBlock__maxOrder}>Максимальный заказ: <strong>{orderLimit}</strong></div>

          <div className={styles.ResearcherBlock__details}>
            <div><Coins size={17} /><span>Стоимость</span><strong>{effectiveTrainingCost.gold} золота · {effectiveTrainingCost.people} людей</strong></div>
            <div><Timer size={17} /><span>Тренировка</span><strong>{trainingTimeSec} секунд</strong></div>
          </div>

          {stats && (
            <div className={styles.ResearcherBlock__stats}>
              <div><Swords size={17} /><span>Атака</span><strong>{stats.attack}</strong></div>
              <div><Shield size={17} /><span>Защита</span><strong>{stats.defense}</strong></div>
              <div><Heart size={17} /><span>Здоровье</span><strong>{stats.health}</strong></div>
              {typeof stats.capacity === 'number' && (
                <div><Backpack size={17} /><span>Вместимость</span><strong>{stats.capacity}</strong></div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className={styles.ResearcherBlock__training}>
        <p><ScrollText size={18} /> Заказано: <strong>{currentTrainingUnits}</strong></p>
        {currentTrainingReadyAt ? (
          <p>Будет готов: {new Date(currentTrainingReadyAt).toLocaleString()}</p>
        ) : (
          <></>
        )}
      </div>
      {errorText && <div className={styles.ResearcherBlock__error}>{errorText}</div>}
    </div>
  );
};

export default UnitOrder;
