import { useMemo, useState, useCallback } from 'react';

import useTabs from '@/hooks/useTabs';
import {
  useModalStore,
  useQueueConstructionImprovementsStore,
  useResourcesStore,
  useBuildingsStore,
  usePeopleStore,
} from '@/store/stores';
import useScienceStore from '@/store/useScienceStore';
import type { ConstructionCost } from '@/store/useBuildingsStore';

import { Button } from '@/components/ui/button/Button';
import { Hammer, Landmark, Pickaxe, Star, Swords, Users, Hourglass } from 'lucide-react';

import styles from './Construction.module.sass';

import {
  type Building,
  type BuildingLevel,
  BuildingLocation,
  TypeBuilding,
} from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';

interface IConstructionProps {
  number: number | undefined;
  type: 'township' | 'empty' | 'center' | 'blocked';
}

type ConstructionMode = 'now' | 'queue';

const EMPTY_COST: ConstructionCost = {};
const SETTLEMENT_CONSTRUCTION_SCIENCE_ID = 'city-settlement-construction';
const RESEARCH_CONSTRUCTION_SCIENCE_ID = 'special-research-construction';
const SPY_GUILD_SCIENCE_ID = 'special-spy-guild';
const SHADOW_GUARD_SCIENCE_ID = 'special-shadow-guard';
const PORTER_CAMP_SCIENCE_ID = 'combat-porter-camp';
const WARRIOR_BARRACKS_SCIENCE_ID = 'combat-warrior-barracks';
const HORSEMAN_CAMP_SCIENCE_ID = 'combat-horseman-camp';
const ARCHER_CAMP_SCIENCE_ID = 'combat-archer-camp';
const FLYING_CAMP_SCIENCE_ID = 'combat-flying-camp';
const SPY_GUILD_BUILDING_ID = 8;
const SHADOW_GUARD_BUILDING_ID = 9;
const PORTER_CAMP_BUILDING_ID = 10;
const WARRIOR_BARRACKS_BUILDING_ID = 11;
const HORSEMAN_CAMP_BUILDING_ID = 12;
const ARCHER_CAMP_BUILDING_ID = 13;
const FLYING_CAMP_BUILDING_ID = 14;

const BUILDING_SCIENCE_REQUIREMENTS: Record<number, { scienceId: string; error: string }> = {
  [SPY_GUILD_BUILDING_ID]: {
    scienceId: SPY_GUILD_SCIENCE_ID,
    error:
      'Для строительства шпионской гильдии изучите науку "Шпионская гильдия"',
  },
  [SHADOW_GUARD_BUILDING_ID]: {
    scienceId: SHADOW_GUARD_SCIENCE_ID,
    error:
      'Для строительства штаба Теневой стражи изучите науку "Теневая стража"',
  },
  [PORTER_CAMP_BUILDING_ID]: {
    scienceId: PORTER_CAMP_SCIENCE_ID,
    error:
      'Для строительства лагеря носильщиков изучите науку "Лагерь носильщиков"',
  },
  [WARRIOR_BARRACKS_BUILDING_ID]: {
    scienceId: WARRIOR_BARRACKS_SCIENCE_ID,
    error:
      'Для строительства казарм воинов изучите науку "Казармы воинов"',
  },
  [HORSEMAN_CAMP_BUILDING_ID]: {
    scienceId: HORSEMAN_CAMP_SCIENCE_ID,
    error:
      'Для строительства лагеря всадников изучите науку "Лагерь всадников"',
  },
  [ARCHER_CAMP_BUILDING_ID]: {
    scienceId: ARCHER_CAMP_SCIENCE_ID,
    error:
      'Для строительства лагеря лучников изучите науку "Лагерь лучников"',
  },
  [FLYING_CAMP_BUILDING_ID]: {
    scienceId: FLYING_CAMP_SCIENCE_ID,
    error:
      'Для строительства лагеря летающих изучите науку "Лагерь летающих"',
  },
};

const SPECIAL_BUILDINGS_WITH_OWN_REQUIREMENTS = new Set([
  SPY_GUILD_BUILDING_ID,
  SHADOW_GUARD_BUILDING_ID,
]);

const TABS = [
  TypeBuilding.Extraction,
  TypeBuilding.Municipal,
  TypeBuilding.Special,
  TypeBuilding.Combat,
] as const;

const TAB_ICONS = {
  [TypeBuilding.Extraction]: Pickaxe,
  [TypeBuilding.Municipal]: Landmark,
  [TypeBuilding.Special]: Star,
  [TypeBuilding.Combat]: Swords,
};

const TOWNSHIP_SCIENCE_ERROR =
  'Для строительства в посёлках изучите науку "Освоение посёлков"';
const TOWNSHIP_MAIN_LEVEL_ERROR =
  'Для строительства улучшите ЦЗ до 5 уровня';
const TOWNSHIP_BUILDING_LOCATION_ERROR = 'Нельзя построить в посёлке';
const SPECIAL_BUILDING_SCIENCE_ERROR =
  'Для строительства исследовательского корпуса изучите науку "Первые исследователи"';
const RESOURCES_ERROR = 'Недостаточно ресурсов для строительства';

const toNeed = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const formatDuration = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  const total = Math.ceil(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}м ${s.toString().padStart(2, '0')}с` : `${s}с`;
};

const isScienceCompleted = (
  completedScienceLevels: Record<string, number>,
  scienceId: string,
) => (completedScienceLevels[scienceId] ?? 0) >= 1;

const getBuildingScienceError = (
  building: Building | null,
  completedScienceLevels: Record<string, number>,
) => {
  if (!building) return undefined;

  const requirement = BUILDING_SCIENCE_REQUIREMENTS[building.id];
  if (
    requirement &&
    !isScienceCompleted(completedScienceLevels, requirement.scienceId)
  ) {
    return requirement.error;
  }

  const usesCommonSpecialRequirement =
    building.type === TypeBuilding.Special &&
    !SPECIAL_BUILDINGS_WITH_OWN_REQUIREMENTS.has(building.id);

  if (
    usesCommonSpecialRequirement &&
    !isScienceCompleted(completedScienceLevels, RESEARCH_CONSTRUCTION_SCIENCE_ID)
  ) {
    return SPECIAL_BUILDING_SCIENCE_ERROR;
  }

  return undefined;
};

const getTownshipError = ({
  type,
  building,
  mainBuildingLvl,
  hasSettlementConstructionScience,
}: {
  type: IConstructionProps['type'];
  building: Building | null;
  mainBuildingLvl: number;
  hasSettlementConstructionScience: boolean;
}) => {
  if (type !== 'township') return null;
  if (!hasSettlementConstructionScience) return TOWNSHIP_SCIENCE_ERROR;
  if (mainBuildingLvl !== 5) return TOWNSHIP_MAIN_LEVEL_ERROR;
  if (building?.buildingLocation === BuildingLocation.Main) {
    return TOWNSHIP_BUILDING_LOCATION_ERROR;
  }

  return null;
};

const getBuildingCardTownshipError = (
  type: IConstructionProps['type'],
  building: Building,
  hasSettlementConstructionScience: boolean,
) => {
  if (type !== 'township') return undefined;
  if (!hasSettlementConstructionScience) return TOWNSHIP_SCIENCE_ERROR;
  if (building.buildingLocation === BuildingLocation.Main) {
    return TOWNSHIP_BUILDING_LOCATION_ERROR;
  }

  return undefined;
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
  const completedScienceLevels = useScienceStore((s) => s.completedScienceLevels);
  const hasSettlementConstructionScience = isScienceCompleted(
    completedScienceLevels,
    SETTLEMENT_CONSTRUCTION_SCIENCE_ID,
  );

  const { activeTab, setActiveTab } = useTabs<TypeBuilding>(TypeBuilding.Extraction);

  const buildingsByTab = useMemo(
    () => getCatalogByType(activeTab),
    [activeTab, getCatalogByType],
  );

  const [activeBuildingId, setActiveBuildingId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [requestError, setRequestError] = useState<string | undefined>();

  const activeBuilding = useMemo(() => {
    if (buildingsByTab.length === 0) return null;

    return (
      buildingsByTab.find((building) => building.id === activeBuildingId) ??
      buildingsByTab[0]
    );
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
    return getTownshipError({
      type,
      building: activeBuilding,
      mainBuildingLvl,
      hasSettlementConstructionScience,
    });
  }, [
    type,
    activeBuilding,
    mainBuildingLvl,
    hasSettlementConstructionScience,
  ]);

  const constructionRulesError = useMemo(() => {
    if (townshipRulesError) return townshipRulesError;

    return getBuildingScienceError(
      activeBuilding,
      completedScienceLevels,
    );
  }, [activeBuilding, completedScienceLevels, townshipRulesError]);

  const buildError = useMemo(() => {
    if (constructionRulesError) return constructionRulesError;
    if (!hasEnoughResources) return RESOURCES_ERROR;
    return undefined;
  }, [constructionRulesError, hasEnoughResources]);

  const isConstructionUnavailable =
    !canBuildInCell || number == null || !activeBuilding;
  const isBuildDisabled = isConstructionUnavailable || Boolean(buildError);
  const isQueueDisabled =
    isConstructionUnavailable || Boolean(constructionRulesError);

  const construct = useCallback(async (mode: ConstructionMode) => {
    const isDisabled = mode === 'now' ? isBuildDisabled : isQueueDisabled;
    if (isDisabled || number == null || !activeBuilding) return;

    const location = type === 'center' ? 'Main' : 'Township';
    setRequestError(undefined);
    setIsLoading(true);

    try {
      const res = await constructBuilding(activeBuilding.id, location, number);

      if (!res.success) {
        setRequestError(res.error);
        return;
      }

      syncWithBackend(res.buildings);
      closeModal();
    } finally {
      setIsLoading(false);
    }
  }, [
    isBuildDisabled,
    isQueueDisabled,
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
      <p className="detail-row resource-row">
        <Hammer size={19} aria-hidden="true" />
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
        <p className="detail-row">
          <Users size={19} aria-hidden="true" />
          Строители: {willAssign} / {required}
        </p>
        <p className="detail-row">
          <Hourglass size={19} aria-hidden="true" />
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
        {TABS.map((tab) => (
          <Button
            key={tab}
            className={activeTab === tab ? styles.active : ''}
            onClick={() => setActiveTab(tab)}
          >
            {(() => {
              const TabIcon = TAB_ICONS[tab];
              return <TabIcon size={19} aria-hidden="true" />;
            })()}
            {tab}
          </Button>
        ))}
      </div>

      <div className={styles.tabContet}>
        {buildingsByTab.map((building) => {
          const isActive = building.id === activeBuilding?.id;
          const cardError =
            getBuildingCardTownshipError(
              type,
              building,
              hasSettlementConstructionScience,
            ) ?? getBuildingScienceError(building, completedScienceLevels);
          const isBlocked = Boolean(cardError);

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
              title={cardError}
            >
              <img src={building.imageUrl} alt={building.title} loading="lazy" />
            </Button>
          );
        })}
      </div>

      <div className={styles.info}>
        <div className={styles.row}>
          <h2>{activeBuilding?.title ?? '—'}</h2>
          <div className="ornament-divider" />
        </div>

        {renderCost}
        {buildersInfo}

        <p className={styles.error}>{requestError ?? buildError}</p>
        <div className={styles.btns}>
          <Button
            type="small"
            tone="success"
            onClick={() => construct('now')}
            disabled={isLoading || isBuildDisabled}
          >
            Строить
          </Button>
          <Button
            type="small"
            onClick={() => construct('queue')}
            disabled={isLoading || isQueueDisabled}
          >
            Добавить в очередь
          </Button>
          <Button type="small" onClick={closeModal} disabled={isLoading}>
            Отмена
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Construction;
