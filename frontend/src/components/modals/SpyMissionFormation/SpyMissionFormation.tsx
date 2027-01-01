import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import usePeopleStore from '@/store/usePeopleStore';
import useResourcesStore from '@/store/useResourcesStore';
import useScienceStore from '@/store/useScienceStore';
import useSpyViewStore, { type SpySnapshot } from '@/store/useSpyViewStore';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { ResourceType } from '@/types/ResourceTypes';
import { Button } from '@/components/ui/button/Button';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import SpyMissionReport from './SpyMissionReport';
import styles from './SpyMissionFormation.module.sass';

type SpyMissionFormationProps = {
  target: ICircularMenuContent;
};

type ResourceLike =
  | number
  | {
      count?: number;
      productionPerHour?: number;
      maxCapacity?: number;
    };

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const getPeopleNumber = (value: unknown) =>
  typeof value === 'number' ? Math.floor(value) : 0;

const getResourceCount = (resource: ResourceLike | undefined) =>
  typeof resource === 'number' ? Math.floor(resource) : Math.floor(resource?.count ?? 0);

const getResourcePerHour = (resource: ResourceLike | undefined) =>
  typeof resource === 'object' && resource !== null
    ? Math.floor(resource.productionPerHour ?? 0)
    : 0;

const getResourceMax = (resource: ResourceLike | undefined) =>
  typeof resource === 'object' && resource !== null ? (resource.maxCapacity ?? 0) : 0;

const parseBigCoordsFromCellKey = (cellKey: string | undefined) => {
  if (!cellKey) return null;

  const [xRaw, yRaw] = cellKey.split('-').map(Number);
  if (!Number.isFinite(xRaw) || !Number.isFinite(yRaw)) return null;

  return { x: xRaw, y: yRaw };
};

const getBigCellDistance = (fromCellKey: string, toCellKey: string) => {
  const from = parseBigCoordsFromCellKey(fromCellKey);
  const to = parseBigCoordsFromCellKey(toCellKey);
  if (!from || !to) return null;

  return Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y));
};

const SpyMissionFormation = ({ target }: SpyMissionFormationProps) => {
  const profile = useAuthStore((state) => state.profile);
  const buildings = useBuildingsStore((state) => state.buildings);
  const setBuildings = useBuildingsStore((state) => state.setBuildings);
  const setCatalog = useBuildingsStore((state) => state.setCatalog);
  const setMainBuildingLvl = useBuildingsStore((state) => state.setMainBuildingLvl);
  const syncCellsWithBackend = useBuildingsStore((state) => state.syncCellsWithBackend);
  const setResources = useResourcesStore((state) => state.setResources);
  const setPeople = usePeopleStore((state) => state.setPeople);
  const completedScienceLevels = useScienceStore((state) => state.completedScienceLevels);
  const enterSpyView = useSpyViewStore((state) => state.enterSpyView);
  const openModal = useModalStore((state) => state.openModal);
  const closeModal = useModalStore((state) => state.closeModal);
  const navigate = useNavigate();
  const [count, setCount] = useState('1');
  const [isSending, setIsSending] = useState(false);
  const [errorText, setErrorText] = useState('');

  const activePossession =
    profile?.possessions.find((possession) => possession.active) ??
    profile?.possessions[0];
  const spyRange = Math.max(1, completedScienceLevels['special-spy-guild'] ?? 0);
  const nearestTargetDistance = useMemo(() => {
    if (!profile?.possessions?.length || !target.mapCellKey) return null;

    const targetCellKey = target.mapCellKey;
    const distances = profile.possessions
      .map((possession) => getBigCellDistance(possession.cellKey, targetCellKey))
      .filter((distance): distance is number => distance !== null);

    if (distances.length === 0) return null;
    return Math.min(...distances);
  }, [profile?.possessions, target.mapCellKey]);
  const isTargetOutOfSpyRange =
    nearestTargetDistance !== null && nearestTargetDistance > spyRange;
  const spyRangeError = isTargetOutOfSpyRange
    ? `Цель слишком далеко для шпионажа. Дальность: ${spyRange}`
    : '';

  const availableSpies = useMemo(
    () =>
      buildings.reduce((total, building) => total + (building.spies?.aliveSpies ?? 0), 0),
    [buildings],
  );

  const parsedCount = useMemo(() => {
    const value = Number(count);
    if (!Number.isFinite(value)) return 0;
    return clamp(Math.floor(value), 0, availableSpies);
  }, [availableSpies, count]);

  const isStartDisabled =
    isSending ||
    availableSpies <= 0 ||
    parsedCount <= 0 ||
    isTargetOutOfSpyRange ||
    !profile?.id ||
    (!target.targetMonsterId &&
      (!target.targetProfileId || !target.targetPossessionId));

  const changeCount = (value: number) => {
    const minimum = availableSpies > 0 ? 1 : 0;
    setCount(String(clamp(Math.floor(value) || minimum, minimum, availableSpies)));
  };

  const enterTargetPossession = (snapshot: SpySnapshot) => {
    enterSpyView(snapshot);
    if (Array.isArray(snapshot.buildings)) {
      setBuildings(snapshot.buildings);
      syncCellsWithBackend(snapshot.buildings);
    }
    if (Array.isArray(snapshot.availableBuildings)) {
      setCatalog(snapshot.availableBuildings);
    }
    if (typeof snapshot.mainBuildingLvl === 'number') {
      setMainBuildingLvl(snapshot.mainBuildingLvl);
    }
    if (snapshot.resources) {
      setResources({
        gold: getResourceCount(snapshot.resources[ResourceType.Gold]),
        wood: getResourceCount(snapshot.resources[ResourceType.Wood]),
        ore: getResourceCount(snapshot.resources[ResourceType.Ore]),
        goldPerHour: getResourcePerHour(snapshot.resources[ResourceType.Gold]),
        woodPerHour: getResourcePerHour(snapshot.resources[ResourceType.Wood]),
        orePerHour: getResourcePerHour(snapshot.resources[ResourceType.Ore]),
        goldMax: getResourceMax(snapshot.resources[ResourceType.Gold]),
        woodMax: getResourceMax(snapshot.resources[ResourceType.Wood]),
        oreMax: getResourceMax(snapshot.resources[ResourceType.Ore]),
        warehouseCapacity:
          getResourceMax(snapshot.resources[ResourceType.Gold]) +
          getResourceMax(snapshot.resources[ResourceType.Wood]) +
          getResourceMax(snapshot.resources[ResourceType.Ore]),
      });
    }
    if (snapshot.people && typeof snapshot.people === 'object') {
      setPeople({
        total: getPeopleNumber(snapshot.people.totalCount),
        free: getPeopleNumber(snapshot.people.count),
        workers: getPeopleNumber(snapshot.people.workersOccupied),
        builders: getPeopleNumber(snapshot.people.buildersOccupied),
        perHour: getPeopleNumber(snapshot.people.productionPerHour),
        max: getPeopleNumber(snapshot.people.maxCapacity),
      });
    }
    navigate('/game');
  };

  const startSpyMission = async () => {
    if (isStartDisabled || !profile?.id) return;

    setErrorText('');
    setIsSending(true);

    try {
      const res = await fetch(target.targetMonsterId ? '/api/inbox/spies/spy' : '/api/game/spies/spy', {
        credentials: 'include',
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
          count: parsedCount,
        }),
      });

      const payload = await res.json().catch(() => null);

      if (!res.ok || !payload?.success) {
        setErrorText(payload?.error ?? 'Ошибка шпионажа');
        return;
      }

      if (Array.isArray(payload.data?.buildings)) {
        setBuildings(payload.data.buildings);
      }

      closeModal();

      const targetSnapshot = payload.data?.targetSnapshot as SpySnapshot | undefined;
      if (payload.data?.spySuccess && targetSnapshot) {
        enterTargetPossession(targetSnapshot);
      }

      if (payload?.data?.report) {
        openModal(
          <SpyMissionReport
            report={payload.data.report}
            spySuccess={payload.data.spySuccess}
          />,
          'info',
          'Отчёт разведки',
          'large',
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className={styles.recon}>
      <div className={styles.route}>
        <div className={styles.routePanel}>
          <span className={styles.label}>Откуда</span>
          <strong>{activePossession?.title ?? 'Владение'}</strong>
          <span className={styles.coordinates}>
            Координаты: {activePossession?.cellKey ?? '—'}
          </span>
        </div>

        <ArrowRight className={styles.routeArrow} size={25} aria-hidden="true" />

        <div className={styles.routePanel}>
          <span className={styles.label}>Куда</span>
          <strong>{target.targetPossessionTitle ?? 'Владение'}</strong>
          <span className={styles.coordinates}>
            Координаты: {target.mapCellKey ?? '—'}
            {target.targetOwnerLogin ? ` · ${target.targetOwnerLogin}` : ''}
          </span>
        </div>
      </div>

      <div className={styles.objective}>
        <strong>Цель миссии</strong>
        <span>Шпионаж</span>
      </div>

      <div className={styles.unit}>
        <TroopCard type="spy" variant="large" count={availableSpies} empty={availableSpies <= 0}
          ariaLabel={`Шпионы: доступно ${availableSpies}`} />

        <div className={styles.unitControls}>
          <span className={styles.label}>Миссию выполняет</span>
          <h2>Шпион</h2>
          <span className={styles.label}>Количество исполнителей</span>

          <div className={styles.stepper}>
            <button
              type="button"
              aria-label="Уменьшить количество"
              onClick={() => changeCount(parsedCount - 1)}
              disabled={isSending || parsedCount <= 1}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <input
              type="number"
              aria-label="Количество шпионов"
              min={availableSpies > 0 ? 1 : 0}
              max={availableSpies}
              value={count}
              onChange={(event) => changeCount(Number(event.target.value))}
              disabled={isSending || availableSpies <= 0}
            />
            <button
              type="button"
              aria-label="Увеличить количество"
              onClick={() => changeCount(parsedCount + 1)}
              disabled={isSending || parsedCount >= availableSpies}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.maxButton}
              onClick={() => changeCount(availableSpies)}
              disabled={isSending || availableSpies <= 0}
            >
              Макс.
            </button>
          </div>
          <span className={styles.coordinates}>
            {parsedCount} из {availableSpies} доступных
          </span>
        </div>
      </div>

      <div className={styles.status} aria-live="polite">
        {availableSpies <= 0 && <strong>Нет доступных шпионов</strong>}
        {spyRangeError && <strong>{spyRangeError}</strong>}
        {errorText && <strong>{errorText}</strong>}
      </div>

      <footer className={styles.actions}>
        <Button
          type="small"
          tone="success"
          onClick={startSpyMission}
          disabled={isStartDisabled}
        >
          {isSending ? 'Отправка...' : 'Начать миссию'}
        </Button>
        <Button type="small" onClick={closeModal} disabled={isSending}>
          Отмена
        </Button>
      </footer>
    </div>
  );
};

export default SpyMissionFormation;
