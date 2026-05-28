import { useEffect, useMemo, useState, useCallback } from 'react';

import useTabs from '@/hooks/useTabs';
import {
  useModalStore,
  useQueueConstructionImprovementsStore,
  useResourcesStore,
  useBuildingsStore,
  usePeopleStore,
} from '@/store/stores';
import useScienceStore from '@/store/useScienceStore';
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
const SETTLEMENT_CONSTRUCTION_SCIENCE_ID = 'city-settlement-construction';
const RESEARCH_CONSTRUCTION_SCIENCE_ID = 'special-research-construction';
const SPY_GUILD_SCIENCE_ID = 'special-spy-guild';
const SHADOW_GUARD_SCIENCE_ID = 'special-shadow-guard';
const SPY_GUILD_BUILDING_ID = 8;
const SHADOW_GUARD_BUILDING_ID = 9;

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
  const hasSettlementConstructionScience = useScienceStore(
    (s) => (s.completedScienceLevels[SETTLEMENT_CONSTRUCTION_SCIENCE_ID] ?? 0) >= 1,
  );
  const hasResearchConstructionScience = useScienceStore(
    (s) => (s.completedScienceLevels[RESEARCH_CONSTRUCTION_SCIENCE_ID] ?? 0) >= 1,
  );
  const hasSpyGuildScience = useScienceStore(
    (s) => (s.completedScienceLevels[SPY_GUILD_SCIENCE_ID] ?? 0) >= 1,
  );
  const hasShadowGuardScience = useScienceStore(
    (s) => (s.completedScienceLevels[SHADOW_GUARD_SCIENCE_ID] ?? 0) >= 1,
  );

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
    if (!hasSettlementConstructionScience)
      return 'Для строительства в посёлках изучите науку "Освоение посёлков"';
    if (mainBuildingLvl !== 5) return 'Для строительства улучшите ЦЗ до 5 уровня';
    if (activeBuilding?.buildingLocation === BuildingLocation.Main)
      return 'Нельзя построить в посёлке';
    return null;
  }, [
    type,
    hasSettlementConstructionScience,
    mainBuildingLvl,
    activeBuilding?.buildingLocation,
  ]);

  const buildError = useMemo(() => {
    if (townshipRulesError) return townshipRulesError;
    if (activeBuilding?.id === SPY_GUILD_BUILDING_ID && !hasSpyGuildScience)
      return 'Для строительства шпионской гильдии изучите науку "Шпионская гильдия"';
    if (activeBuilding?.id === SHADOW_GUARD_BUILDING_ID && !hasShadowGuardScience)
      return 'Для строительства штаба Теневой стражи изучите науку "Теневая стража"';
    if (
      activeBuilding?.type === TypeBuilding.Special &&
      activeBuilding.id !== SPY_GUILD_BUILDING_ID &&
      activeBuilding.id !== SHADOW_GUARD_BUILDING_ID &&
      !hasResearchConstructionScience
    )
      return 'Для строительства исследовательского корпуса изучите науку "Первые исследователи"';
    if (!hasEnoughResources) return 'Недостаточно ресурсов для строительства';
    return undefined;
  }, [
    activeBuilding?.type,
    activeBuilding?.id,
    hasEnoughResources,
    hasResearchConstructionScience,
    hasShadowGuardScience,
    hasSpyGuildScience,
    townshipRulesError,
  ]);

  const isBuildDisabled =
    !canBuildInCell ||
    number == null ||
    !activeBuilding ||
    Boolean(townshipRulesError) ||
    (activeBuilding.id === SPY_GUILD_BUILDING_ID && !hasSpyGuildScience) ||
    (activeBuilding.id === SHADOW_GUARD_BUILDING_ID && !hasShadowGuardScience) ||
    (activeBuilding.type === TypeBuilding.Special &&
      activeBuilding.id !== SPY_GUILD_BUILDING_ID &&
      activeBuilding.id !== SHADOW_GUARD_BUILDING_ID &&
      !hasResearchConstructionScience) ||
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
          const isActive = building.id === activeBuildingId;
          const isBlocked =
            (type === 'township' &&
              (!hasSettlementConstructionScience ||
                building.buildingLocation === BuildingLocation.Main)) ||
            (building.id === SPY_GUILD_BUILDING_ID && !hasSpyGuildScience) ||
            (building.id === SHADOW_GUARD_BUILDING_ID && !hasShadowGuardScience) ||
            (building.type === TypeBuilding.Special &&
              building.id !== SPY_GUILD_BUILDING_ID &&
              building.id !== SHADOW_GUARD_BUILDING_ID &&
              !hasResearchConstructionScience);

          return (
            <Button
              key={building.id}
              onClick={() => setActiveBuildingId(building.id)}
              className={[
                styles.buildingCard,
                isActive ? styles.active : '',
                isBlocked ? styles.blocked : '',
              ]
                .filter(Boolean)
                .join(' ')}
              title={
                type === 'township' && !hasSettlementConstructionScience
                  ? 'Для строительства в посёлках изучите науку "Освоение посёлков"'
                  : building.id === SPY_GUILD_BUILDING_ID && !hasSpyGuildScience
                    ? 'Для строительства шпионской гильдии изучите науку "Шпионская гильдия"'
                    : building.id === SHADOW_GUARD_BUILDING_ID && !hasShadowGuardScience
                      ? 'Для строительства штаба Теневой стражи изучите науку "Теневая стража"'
                      : building.type === TypeBuilding.Special &&
                          building.id !== SPY_GUILD_BUILDING_ID &&
                          building.id !== SHADOW_GUARD_BUILDING_ID &&
                          !hasResearchConstructionScience
                        ? 'Для строительства исследовательского корпуса изучите науку "Первые исследователи"'
                        : undefined
              }
            >
              <img src={building.imageUrl} alt={building.title} loading="lazy" />
            </Button>
          );
        })}
      </div>

      <div className={styles.info}>
        <div className={styles.row}>
          <h4>{activeBuilding?.title ?? '—'}</h4>
        </div>

        {renderCost}
        {buildersInfo}

        <p className={styles.error}>{buildError}</p>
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
