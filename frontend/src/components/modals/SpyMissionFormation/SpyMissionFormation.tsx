import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import usePeopleStore from '@/store/usePeopleStore';
import useResourcesStore from '@/store/useResourcesStore';
import useSpyViewStore, { type SpySnapshot } from '@/store/useSpyViewStore';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { ResourceType } from '@/types/ResourceTypes';
import { Button } from '@/components/ui/button/Button';
import SpyMissionReport from './SpyMissionReport';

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

const getNumber = (value: unknown) => (typeof value === 'number' ? value : 0);

const getResourceCount = (resource: ResourceLike | undefined) =>
  typeof resource === 'number' ? Math.floor(resource) : Math.floor(resource?.count ?? 0);

const getResourcePerHour = (resource: ResourceLike | undefined) =>
  typeof resource === 'object' && resource !== null
    ? Math.floor(resource.productionPerHour ?? 0)
    : 0;

const getResourceMax = (resource: ResourceLike | undefined) =>
  typeof resource === 'object' && resource !== null ? resource.maxCapacity ?? 0 : 0;

const SpyMissionFormation = ({ target }: SpyMissionFormationProps) => {
  const profile = useAuthStore((state) => state.profile);
  const buildings = useBuildingsStore((state) => state.buildings);
  const setBuildings = useBuildingsStore((state) => state.setBuildings);
  const setCatalog = useBuildingsStore((state) => state.setCatalog);
  const setMainBuildingLvl = useBuildingsStore((state) => state.setMainBuildingLvl);
  const syncCellsWithBackend = useBuildingsStore((state) => state.syncCellsWithBackend);
  const setResources = useResourcesStore((state) => state.setResources);
  const setPeople = usePeopleStore((state) => state.setPeople);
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

  const availableSpies = useMemo(
    () =>
      buildings.reduce(
        (total, building) => total + (building.spies?.aliveSpies ?? 0),
        0,
      ),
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
    !profile?.id ||
    !target.targetProfileId ||
    !target.targetPossessionId;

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
        total: getNumber(snapshot.people.totalCount),
        free: getNumber(snapshot.people.count),
        workers: getNumber(snapshot.people.workersOccupied),
        builders: getNumber(snapshot.people.buildersOccupied),
        perHour: getNumber(snapshot.people.productionPerHour),
        max: getNumber(snapshot.people.maxCapacity),
      });
    }
    navigate('/game');
  };

  const startSpyMission = async () => {
    if (isStartDisabled || !profile?.id) return;

    setErrorText('');
    setIsSending(true);

    try {
      const res = await fetch('/api/game/spies/spy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          targetProfileId: target.targetProfileId,
          targetPossessionId: target.targetPossessionId,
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
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      style={{
        width: 'min(560px, calc(100vw - 32px))',
        minHeight: 460,
        color: 'white',
        textShadow:
          '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000',
        background: 'rgba(10, 10, 8, 0.86)',
        border: '1px solid #d7c879',
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      <h2 style={{ textAlign: 'center', color: '#b8ccff' }}>
        Формирование и отправка миссии
      </h2>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '170px 1fr',
          gap: '16px 14px',
          alignItems: 'center',
        }}
      >
        <strong>Откуда</strong>
        <div>
          {activePossession?.title ?? 'Владение'} [{activePossession?.cellKey ?? '-'}]
        </div>

        <strong>Куда</strong>
        <div>
          {target.targetPossessionTitle ?? 'Владение'} [{target.mapCellKey ?? '-'}]{' '}
          <strong>{target.targetOwnerLogin ?? ''}</strong>
        </div>

        <strong>Цель</strong>
        <div>Шпионаж</div>

        <strong>Количество</strong>
        <div>
          <input
            type="number"
            min={0}
            max={availableSpies}
            value={count}
            onChange={(event) => setCount(event.target.value)}
            disabled={isSending || availableSpies <= 0}
            style={{ width: 92, minHeight: 34, fontSize: 18 }}
          />
          <span style={{ marginLeft: 8 }}>из {availableSpies}</span>
        </div>

        <strong>Миссию выполняет</strong>
        <div>
          <div
            style={{
              width: 104,
              minHeight: 124,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <img
              src="/assets/units/Шпион-1-Раса.png"
              alt=""
              loading="lazy"
              style={{ width: 104, height: 104, objectFit: 'cover' }}
            />
            <strong>
              {parsedCount}/{availableSpies}
            </strong>
          </div>
        </div>
      </div>

      <div
        style={{
          marginTop: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {availableSpies <= 0 && <strong>Нет доступных шпионов</strong>}
        {errorText && <strong>{errorText}</strong>}
        <Button type="small" onClick={startSpyMission} disabled={isStartDisabled}>
          {isSending ? '...' : 'Начать миссию'}
        </Button>
      </div>
    </div>
  );
};

export default SpyMissionFormation;
