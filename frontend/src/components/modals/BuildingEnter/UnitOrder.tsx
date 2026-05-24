import { useCallback, useEffect, useMemo, useState } from 'react';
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
  aliveUnits: number;
  trainingUnits: number;
  trainingReadyAt: number;
  unitStateKey: string;
  fields: UnitFields;
  orderEndpoint: string;
  unitTitle: string;
  imageUrl: string;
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
  aliveUnits,
  trainingUnits,
  trainingReadyAt,
  unitStateKey,
  fields,
  orderEndpoint,
  unitTitle,
  imageUrl,
}: UnitOrderProps) => {
  const [count, setCount] = useState('1');
  const [currentAliveUnits, setCurrentAliveUnits] = useState(aliveUnits);
  const [currentTrainingUnits, setCurrentTrainingUnits] = useState(trainingUnits);
  const [currentTrainingReadyAt, setCurrentTrainingReadyAt] =
    useState(trainingReadyAt);
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState('');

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

  const freeSlots = Math.max(0, maxUnits - currentAliveUnits - currentTrainingUnits);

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

    if (parsedCount > freeSlots) {
      return setErrorText(`Недостаточно мест. Доступно: ${freeSlots}`);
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
        const text = await res.text().catch(() => '');
        throw new Error(text || `Ошибка запроса: ${res.status}`);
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
    freeSlots,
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
          <p>
            {currentAliveUnits}/{maxUnits}
          </p>
        </div>

        <div className={styles.ResearcherBlock__info}>
          <div className={styles.ResearcherBlock__order}>
            <p>Количество</p>

            <input
              type="number"
              min={0}
              max={freeSlots}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              disabled={isLoading}
            />

            <Button
              type="small"
              onClick={onOrder}
              disabled={isLoading || freeSlots === 0}
            >
              {isLoading ? '...' : 'Заказать'}
            </Button>
          </div>
          <div>Стоимость: 1000 золота и 100 свободных людей</div>
          <div>Время тренировки: 30 секунд</div>
        </div>
      </div>
      <div className={styles.ResearcherBlock__training}>
        <p>Заказано: {currentTrainingUnits}</p>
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
