import { useEffect, useMemo, useState, useCallback } from 'react';

import useTabs from '@/hooks/useTabs';
import {
  useModalStore,
  useQueueConstructionImprovementsStore,
  useResourcesStore,
  useBuildingsStore,
  usePeopleStore,
} from '@/store/stores';
import { ConstructionCost } from '@/store/useBuildingsStore';

import { Button } from '@/components/ui/button/Button';

import styles from './Construction.module.sass';

import { BuildingLevel, BuildingLocation, TypeBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';

interface IConstructionProps {
  number: number | undefined;
  type: 'township' | 'empty' | 'center' | 'blocked';
}

const EMPTY_COST: ConstructionCost = {};

const toNeed = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const formatDuration = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  const total = Math.ceil(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}м ${s.toString().padStart(2, '0')}с` : `${s}с`;
};

const Construction = ({ number, type }: IConstructionProps) => {
  const closeModal = useModalStore((s) => s.closeModal);
  const syncWithBackend = useQueueConstructionImprovementsStore((s) => s.syncWithBackend);

  const { gold, wood, ore, constructBuilding } = useResourcesStore();
  const {
    getCatalogByType,
    getConstructionCost,
    mainBuildingLvl,
    constructionSpeedMultiplier,
  } = useBuildingsStore();

  // ✅ свободные жители
  const freePeople = usePeopleStore((s) => s.free);

  const { activeTab, setActiveTab } = useTabs<TypeBuilding>(TypeBuilding.Extraction);

  const buildingsByTab = useMemo(
    () => getCatalogByType(activeTab),
    [activeTab, getCatalogByType],
  );

  const [activeBuildingId, setActiveBuildingId] = useState<number | null>(null);

  useEffect(() => {
    if (buildingsByTab.length === 0) {
      setActiveBuildingId(null);
      return;
    }

    setActiveBuildingId((prev) =>
      prev != null && buildingsByTab.some((b) => b.id === prev)
        ? prev
        : buildingsByTab[0].id,
    );
  }, [buildingsByTab]);

  const activeBuilding = useMemo(() => {
    if (activeBuildingId == null) return null;
    return buildingsByTab.find((b) => b.id === activeBuildingId) ?? null;
  }, [buildingsByTab, activeBuildingId]);

  const constructionCost: ConstructionCost = useMemo(() => {
    if (!activeBuilding) return EMPTY_COST;
    return getConstructionCost(activeBuilding.id, 1);
  }, [activeBuilding, getConstructionCost]);

  const canBuildInCell = type === 'center' || type === 'township';

  const hasEnoughResources = useMemo(() => {
    const needGold = toNeed(constructionCost[ResourceType.Gold]);
    const needWood = toNeed(constructionCost[ResourceType.Wood]);
    const needOre = toNeed(constructionCost[ResourceType.Ore]);
    return gold >= needGold && wood >= needWood && ore >= needOre;
  }, [constructionCost, gold, wood, ore]);

  const townshipRulesError = useMemo(() => {
    if (type !== 'township') return null;
    if (mainBuildingLvl !== 5) return 'Для строительства улучшите ЦЗ до 5 уровня';
    if (activeBuilding?.buildingLocation === BuildingLocation.Main)
      return 'Нельзя построить в посёлке';
    return null;
  }, [type, mainBuildingLvl, activeBuilding?.buildingLocation]);

  const buildError = useMemo(() => {
    if (townshipRulesError) return townshipRulesError;
    if (!hasEnoughResources) return 'Недостаточно ресурсов для строительства';
    return undefined;
  }, [hasEnoughResources, townshipRulesError]);

  const isBuildDisabled =
    !canBuildInCell ||
    number == null ||
    !activeBuilding ||
    Boolean(townshipRulesError) ||
    !hasEnoughResources;

  const construct = useCallback(async () => {
    if (isBuildDisabled || number == null || !activeBuilding) return;

    const location = type === 'center' ? 'Main' : 'Township';
    const res = await constructBuilding(activeBuilding.id, location, number);

    if (!res.success) return;

    syncWithBackend(res.buildings);
    closeModal();
  }, [
    isBuildDisabled,
    number,
    activeBuilding,
    type,
    constructBuilding,
    syncWithBackend,
    closeModal,
  ]);

  const renderCost = useMemo(() => {
    const g = toNeed(constructionCost[ResourceType.Gold]);
    const w = toNeed(constructionCost[ResourceType.Wood]);
    const o = toNeed(constructionCost[ResourceType.Ore]);

    return (
      <p>
        Необходимо:
        {g > 0 && <span>Золото: {g}</span>}
        {w > 0 && <span>Дерево: {w}</span>}
        {o > 0 && <span>Камень: {o}</span>}
      </p>
    );
  }, [constructionCost]);

  const buildersInfo = useMemo(() => {
    const required = toNeed(constructionCost.population);
    if (!activeBuilding || required <= 0) return null;

    const lvl1 =
      activeBuilding.levels?.find((l: BuildingLevel) => l?.level === 1) ??
      activeBuilding.levels?.[0];

    const baseSec =
      (typeof lvl1?.upgradeTimeSec === 'number' ? lvl1.upgradeTimeSec : undefined) ?? 0;

    const free = Math.max(0, freePeople || 0);
    const willAssign = clamp(Math.floor(free), 0, Math.floor(required));

    const speed =
      typeof constructionSpeedMultiplier === 'number' && constructionSpeedMultiplier > 0
        ? constructionSpeedMultiplier
        : 1;

    const totalWork = baseSec * required;

    const timeSec =
      willAssign > 0 ? totalWork / (willAssign * speed) : Number.POSITIVE_INFINITY;

    const timeText =
      willAssign > 0 ? formatDuration(timeSec) : 'Нет свободных строителей';

    return (
      <>
        <p>
          Строители: {willAssign} / {required}
        </p>
        <p>
          Время строительства: {timeText}{' '}
          {willAssign > 0 && baseSec > 0 && (
            <span>(Базовая: {formatDuration(baseSec)})</span>
          )}
        </p>
      </>
    );
  }, [
    activeBuilding,
    constructionCost.population,
    freePeople,
    constructionSpeedMultiplier,
  ]);

  return (
    <div className={styles.modalConstruction}>
      <div className={styles.tabs}>
        <Button onClick={() => setActiveTab(TypeBuilding.Extraction)}>
          {TypeBuilding.Extraction}
        </Button>
        <Button onClick={() => setActiveTab(TypeBuilding.Municipal)}>
          {TypeBuilding.Municipal}
        </Button>
        <Button onClick={() => setActiveTab(TypeBuilding.Special)}>
          {TypeBuilding.Special}
        </Button>
      </div>

      <div className={styles.tabContet}>
        {buildingsByTab.map((building) => {
          const isBlocked =
            type === 'township' && building.buildingLocation === BuildingLocation.Main;

          return (
            <Button
              key={building.id}
              onClick={() => setActiveBuildingId(building.id)}
              className={isBlocked ? styles.blocked : ''}
            >
              {building.title}
            </Button>
          );
        })}
      </div>

      <div className={styles.info}>
        <div className={styles.row}>
          <h4>
            {activeBuilding?.title ?? '—'}
            <span>{buildError}</span>
          </h4>
        </div>

        {renderCost}
        {buildersInfo}

        <div className={styles.btns}>
          <Button type="small" onClick={construct} disabled={isBuildDisabled}>
            Строить
          </Button>
          <Button type="small" onClick={closeModal}>
            Отмена
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Construction;
