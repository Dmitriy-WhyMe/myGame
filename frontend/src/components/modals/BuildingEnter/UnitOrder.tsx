import { useCallback, useEffect, useMemo, useState } from 'react';
import { Backpack, Coins, Heart, Minus, Plus, ScrollText, Shield, Swords, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button/Button';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import { wsService } from '@/services/wsService';
import { getAffordableTrainingCount } from './trainingAffordability';
import useTrainingOrderBudget from './useTrainingOrderBudget';
import type { PlayerProfile } from '@/types/PlayerProfileTypes';
import useSpyViewStore from '@/store/useSpyViewStore';
import AutoResearchPanel from './AutoResearchPanel';
import styles from './BuildingEnterModal.module.sass';

type UnitFields = {
  alive: string;
  training: string;
  nextReadyAt: string;
};

type UnitOrderProps = {
  profile: PlayerProfile | null;
  buildingId: string | null;
  maxUnits: number | undefined;
  maxOrderCount?: number;
  unlimitedUnits?: boolean;
  trainingTimeSec?: number;
  aliveUnits: number | undefined;
  trainingUnits: number;
  trainingReadyAt: number;
  unitStateKey: string;
  troopType?: string;
  fields: UnitFields;
  orderEndpoint: string;
  unitTitle: string;
  unitLevel?: number;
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

const formatNumber = new Intl.NumberFormat('ru-RU');

const formatTrainingDuration = (seconds: number) => {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [
    days > 0 ? `${formatNumber.format(days)} д` : '',
    hours > 0 ? `${hours} ч` : '',
    minutes > 0 ? `${minutes} мин` : '',
    remainder > 0 || seconds === 0 ? `${remainder} с` : '',
  ].filter(Boolean).join(' ');
};

const readNumberField = (source: unknown, field: string) => {
  if (!source || typeof source !== 'object') return 0;
  const value = (source as Record<string, unknown>)[field];
  return typeof value === 'number' ? value : 0;
};

const readKnownCount = (source: unknown, field: string): number | undefined => {
  if (!source || typeof source !== 'object') return undefined;
  const value = (source as Record<string, unknown>)[field];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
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
  troopType,
  fields,
  orderEndpoint,
  unitTitle,
  unitLevel,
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
  const activePossession = profile?.possessions?.find(possession => possession.active);
  const activePossessionId = activePossession?.id;
  const isSpyView = useSpyViewStore(state => state.isViewing);
  const { budget, getFreshBudget, requestRefresh } = useTrainingOrderBudget(buildingId, profile?.id, activePossessionId);
  // The special training endpoints use fixed per-unit prices; combat prices
  // come from the server's current, science-adjusted unit stats.
  const effectiveTrainingCost = trainingCost ?? (unitStateKey === 'combatUnits' ? undefined : { gold: 1000, people: 100 });
  // Intelligence slots belong to this building. The badge shows living units
  // against its full current capacity; queued units only reduce the order limit.
  const intelligenceCount = unitStateKey === 'spies' || unitStateKey === 'shadowGuards'
    ? `${currentAliveUnits === undefined ? '—' : formatNumber.format(currentAliveUnits)}/${maxUnits === undefined ? '—' : formatNumber.format(maxUnits)}`
    : undefined;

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

      setCurrentAliveUnits(readKnownCount(unitState, fields.alive));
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
    : Math.max(0, (maxUnits ?? 0) - (currentAliveUnits ?? 0) - currentTrainingUnits);
  const rawOrderLimit = Math.min(freeSlots, maxOrderCount ?? freeSlots);
  const orderLimit = Number.isFinite(rawOrderLimit)
    ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(rawOrderLimit))) : 0;

  const parsedCount = useMemo(() => Number(count), [count]);
  const validCount = Number.isSafeInteger(parsedCount) && parsedCount > 0 && parsedCount <= orderLimit;
  const affordableCount = getAffordableTrainingCount(orderLimit, effectiveTrainingCost, budget?.gold, budget?.people);
  const quickLimit = affordableCount ?? orderLimit;

  const addTen = () => {
    const freshBudget = getFreshBudget();
    const affordable = getAffordableTrainingCount(orderLimit, effectiveTrainingCost, freshBudget?.gold, freshBudget?.people);
    const limit = affordable ?? orderLimit;
    setCount(current => {
      const n = Number(current);
      const base = Number.isSafeInteger(n) && n > 0 ? n : 0;
      return String(Math.min(limit, base + 10));
    });
  };

  const selectAffordableMaximum = () => {
    const freshBudget = getFreshBudget();
    const limit = getAffordableTrainingCount(orderLimit, effectiveTrainingCost, freshBudget?.gold, freshBudget?.people);
    if (limit === undefined) {
      requestRefresh();
      return;
    }
    setCount(String(limit));
  };

  useEffect(() => {
    setCount(current => {
      if (orderLimit === 0) return '0';
      const n = Number(current);
      if (Number.isSafeInteger(n) && n > orderLimit) return String(orderLimit);
      return current === '0' ? '1' : current;
    });
  }, [orderLimit]);

  const changeCount = (delta: number) => {
    setCount(current => {
      if (orderLimit === 0) return '0';
      const n = Number(current);
      const base = Number.isSafeInteger(n) && n > 0 ? n : 0;
      return String(Math.max(1, Math.min(orderLimit, base + delta)));
    });
  };

  const clampCountOnBlur = () => {
    if (Number.isSafeInteger(parsedCount) && parsedCount > orderLimit) {
      setCount(String(orderLimit));
    }
  };

  const quantityForCost = count.trim() === '' || parsedCount === 0 ? 0 : validCount ? parsedCount : undefined;
  const totalTrainingCost = useMemo(() => {
    if (quantityForCost === undefined || !effectiveTrainingCost) return undefined;
    const { gold, people } = effectiveTrainingCost;
    if (!Number.isSafeInteger(gold) || gold < 0 || !Number.isSafeInteger(people) || people < 0) return undefined;
    const totalGold = gold * quantityForCost;
    const totalPeople = people * quantityForCost;
    if (!Number.isSafeInteger(totalGold) || !Number.isSafeInteger(totalPeople)) return undefined;
    return { gold: totalGold, people: totalPeople };
  }, [effectiveTrainingCost, quantityForCost]);

  // Each new unit is trained sequentially. This is the duration of this order,
  // not the remaining time or completion time of the already existing queue.
  const totalTrainingSeconds = quantityForCost !== undefined
    && Number.isSafeInteger(trainingTimeSec) && trainingTimeSec >= 1
    && Number.isSafeInteger(trainingTimeSec * quantityForCost)
    ? trainingTimeSec * quantityForCost : undefined;
  const onOrder = useCallback(async () => {
    setErrorText('');

    const profileId = profile?.id;

    if (!profileId) return setErrorText('Не найден profileId');
    if (!buildingId) return setErrorText('Не найден buildingId');

    if (!Number.isSafeInteger(parsedCount) || parsedCount <= 0) {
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
        setCurrentAliveUnits(readKnownCount(nextUnitState, fields.alive));
        setCurrentTrainingUnits(readNumberField(nextUnitState, fields.training));
        setCurrentTrainingReadyAt(readNumberField(nextUnitState, fields.nextReadyAt));
      }
    } catch (e) {
      setErrorText(e instanceof Error ? e.message : 'Неизвестная ошибка');
    } finally {
      requestRefresh();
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
    requestRefresh,
  ]);

  return (
    <div className={styles.ResearcherBlock}>
      <div className={styles.ResearcherBlock__section}>
        {troopType ? <TroopCard type={troopType} title={unitTitle} imageUrl={imageUrl} variant="large"
          count={intelligenceCount}
          className={styles.ResearcherBlock__troopCard} /> :
          <div className={styles.ResearcherBlock__img}>
            <img src={imageUrl} alt={unitTitle} loading="lazy" />
            {!unlimitedUnits && <p>{`${currentAliveUnits ?? 0}/${maxUnits ?? 0}`}</p>}
          </div>}

        <div className={styles.ResearcherBlock__info}>
          <div className={styles.ResearcherBlock__heading}>
            <div>
              <span>Тренировка отряда</span>
              <h3>{unitTitle}</h3>
            </div>
            {typeof unitLevel === 'number' && Number.isInteger(unitLevel) && unitLevel > 0 &&
              <span className={styles.ResearcherBlock__level}>{unitLevel} уровень</span>}
          </div>

          <div className={styles.ResearcherBlock__order}>
            <label htmlFor={`unit-count-${unitStateKey}`}>Количество</label>
            <div className={styles.ResearcherBlock__quantity}>
              <Button
                className={styles.ResearcherBlock__quantityButton}
                onClick={() => changeCount(-1)}
                disabled={isLoading || orderLimit === 0 || (Number.isSafeInteger(parsedCount) && parsedCount <= 1)}
                aria-label="Уменьшить количество"
              >
                <Minus size={15} />
              </Button>
              <input
                id={`unit-count-${unitStateKey}`}
                type="number"
                min={orderLimit > 0 ? 1 : 0}
                max={orderLimit}
                step={1}
                inputMode="numeric"
                value={count}
                onChange={(e) => setCount(e.target.value)}
                onBlur={clampCountOnBlur}
                aria-invalid={Boolean(orderLimit > 0 && count.trim() !== '' && !validCount)}
                disabled={isLoading || orderLimit === 0}
              />
              <Button
                className={styles.ResearcherBlock__quantityButton}
                onClick={() => changeCount(1)}
                disabled={isLoading || orderLimit === 0 || (Number.isSafeInteger(parsedCount) && parsedCount >= orderLimit)}
                aria-label="Увеличить количество"
              >
                <Plus size={15} />
              </Button>
            </div>
            <div className={styles.ResearcherBlock__quickActions} role="group" aria-label="Быстрый выбор количества">
              <button
                type="button"
                aria-label="Увеличить количество на 10"
                title={affordableCount === undefined ? 'Добавить 10 (до лимита заказа; баланс уточняется)' : 'Добавить 10 в пределах доступных ресурсов'}
                onClick={addTen}
                disabled={isLoading || quickLimit === 0 || (Number.isSafeInteger(parsedCount) && parsedCount >= quickLimit)}
              ><Plus size={15} aria-hidden="true" /><span>10</span></button>
              <button
                type="button"
                aria-label="Максимум по ресурсам"
                title={affordableCount === undefined ? 'Максимум недоступен: баланс или стоимость ещё не подтверждены' : `Максимум по ресурсам: ${formatNumber.format(affordableCount)}`}
                onClick={selectAffordableMaximum}
                disabled={isLoading || affordableCount === undefined || parsedCount === affordableCount}
              ><Coins size={17} aria-hidden="true" /><span>Макс</span></button>
            </div>
            <Button
              type="small"
              tone="success"
              className={styles.ResearcherBlock__orderButton}
              onClick={onOrder}
              disabled={isLoading || !validCount}
            >
              {isLoading ? '...' : 'Заказать'}
            </Button>
          </div>

          <div className={styles.ResearcherBlock__maxOrder}>Максимальный заказ: <strong>{orderLimit}</strong></div>

          <div className={styles.ResearcherBlock__details}>
            <div><Coins size={17} /><span>Стоимость</span><strong aria-live="polite">{totalTrainingCost ? `${formatNumber.format(totalTrainingCost.gold)} золота · ${formatNumber.format(totalTrainingCost.people)} людей` : '—'}</strong></div>
            <div><Timer size={17} /><span>Тренировка</span><strong aria-live="polite">{totalTrainingSeconds === undefined ? '—' : formatTrainingDuration(totalTrainingSeconds)}</strong></div>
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
      {unitStateKey === 'researchers' && !isSpyView && profile && buildingId && activePossession && (
        <AutoResearchPanel
          key={`${profile.id}:${activePossession.id}:${buildingId}`}
          profileId={profile.id}
          possessionId={activePossession.id}
          buildingId={buildingId}
          originCellKey={activePossession.cellKey}
        />
      )}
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
