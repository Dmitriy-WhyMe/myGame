import { useMemo, useState } from 'react';
import WarehousePanel from './WarehousePanel';
import {
  Castle,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Gem,
  Home,
  MapPin,
  Pickaxe,
  Users,
  Warehouse,
} from 'lucide-react';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import useSpyViewStore from '@/store/useSpyViewStore';
import useScienceStore from '@/store/useScienceStore';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';
import { BuildingLocation, type ICombatUnits, type PlayerBuilding, TypeBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';
import UnitOrder from './UnitOrder';
import { getTroopPresentation } from '@/components/shared/TroopCard/troopPresentation';
import styles from './BuildingEnterModal.module.sass';

type BuildingEnterModalProps = {
  content: ICircularMenuContent;
};

const RESOURCE_PRODUCTION_SCIENCE: Record<ResourceType, string> = {
  [ResourceType.Gold]: 'economic-merchantship',
  [ResourceType.Wood]: 'economic-woodworking',
  [ResourceType.Ore]: 'economic-ore-sorting',
};

const WAREHOUSE_LOGISTICS_SCIENCE_ID = 'economic-warehouse-logistics';
const SETTLEMENT_CONSTRUCTION_SCIENCE_ID = 'city-settlement-construction';
const SETTLEMENT_PRODUCTION_BONUS_BY_LEVEL = {
  2: 0.1,
  3: 0.2,
  4: 0.3,
};
const COMMON_UNIT_ORDER_FIELDS = {
  trainingField: 'trainingInProgress',
  nextReadyAtField: 'nextReadyAt',
} as const;

const COMBAT_UNIT_ORDER_DEFAULTS = {
  unitStateKey: 'combatUnits',
  aliveField: 'alive',
  maxOrderCount: 50,
  maxOrderCountField: 'maxUnitOrderCount',
  trainingTimeField: 'unitTrainingTimeSec',
  unlimitedUnits: true,
  ...COMMON_UNIT_ORDER_FIELDS,
} as const;

const UNIT_ORDER_CONFIGS = [
  {
    enabledForBuildingTitle: 'Исследовательский корпус',
    unitStateKey: 'researchers',
    maxLevelField: 'numberResearchers',
    aliveField: 'aliveResearchers',
    ...COMMON_UNIT_ORDER_FIELDS,
    orderEndpoint: '/api/game/buildings/researchers/order',
    unitTitle: 'Исследователь',
    imageUrl: '/assets/units/Исследователь-1-Раса.png',
  },
  {
    enabledForBuildingTitle: 'Шпионская гильдия',
    unitStateKey: 'spies',
    maxLevelField: 'numberSpies',
    aliveField: 'aliveSpies',
    ...COMMON_UNIT_ORDER_FIELDS,
    orderEndpoint: '/api/game/buildings/spies/order',
    unitTitle: 'Шпион',
  },
  {
    enabledForBuildingTitle: 'Штаб Теневой стражи',
    unitStateKey: 'shadowGuards',
    maxLevelField: 'numberShadowGuards',
    aliveField: 'aliveShadowGuards',
    ...COMMON_UNIT_ORDER_FIELDS,
    orderEndpoint: '/api/game/buildings/shadow-guards/order',
    unitTitle: 'Теневой страж',
  },
  {
    enabledForBuildingTitle: 'Лагерь носильщиков',
    enabledForBuildingId: 10,
    combatUnitType: 'porter',
    ...COMBAT_UNIT_ORDER_DEFAULTS,
    orderEndpoint: '/api/game/buildings/porters/order',
    unitTitle: 'Носильщик',

  },
  {
    enabledForBuildingTitle: 'Казармы воинов',
    enabledForBuildingId: 11,
    combatUnitType: 'warrior',
    ...COMBAT_UNIT_ORDER_DEFAULTS,
    orderEndpoint: '/api/game/buildings/warriors/order',
    unitTitle: 'Воин',

  },
  {
    enabledForBuildingTitle: 'Лагерь всадников',
    enabledForBuildingId: 12,
    combatUnitType: 'horseman',
    ...COMBAT_UNIT_ORDER_DEFAULTS,
    orderEndpoint: '/api/game/buildings/horsemen/order',
    unitTitle: 'Всадник',

  },
  {
    enabledForBuildingTitle: 'Лагерь лучников',
    enabledForBuildingId: 13,
    combatUnitType: 'archer',
    ...COMBAT_UNIT_ORDER_DEFAULTS,
    orderEndpoint: '/api/game/buildings/archers/order',
    unitTitle: 'Лучник',

  },
  {
    enabledForBuildingTitle: 'Лагерь летающих',
    enabledForBuildingId: 14,
    combatUnitType: 'flying',
    ...COMBAT_UNIT_ORDER_DEFAULTS,
    orderEndpoint: '/api/game/buildings/flying/order',
    unitTitle: 'Летающий',

  },
] as const;

const getScienceBonus = (
  completedScienceLevels: Record<string, number>,
  scienceId: string,
  bonusByLevel: Record<number, number>,
) => {
  const completedLevel = completedScienceLevels[scienceId] ?? 0;
  const matchedLevel = Object.keys(bonusByLevel)
    .map(Number)
    .filter((level) => level <= completedLevel)
    .sort((a, b) => b - a)[0];

  return matchedLevel ? bonusByLevel[matchedLevel] : 0;
};

const getScienceEffectPercent = (
  scienceTree: ReturnType<typeof useScienceStore.getState>['scienceTree'],
  scienceId: string,
  completedLevel: number,
) => {
  const science = scienceTree
    .flatMap((branch) => branch.sciences)
    .find((item) => item.id === scienceId);
  if (!science) return 0;

  const levelData = science.levels
    .filter((level) => level.level <= completedLevel)
    .sort((a, b) => b.level - a.level)[0];
  if (!levelData) return 0;

  const effectText = levelData.effects.find((effect) =>
    /[+-]\d+(?:[.,]\d+)?%/.test(effect),
  );
  const match = effectText?.match(/([+-]\d+(?:[.,]\d+)?)%/);

  return match ? Math.abs(Number(match[1].replace(',', '.'))) / 100 : 0;
};

const formatBuildingValue = (value: number) => Math.trunc(value);

const getNumberField = (source: unknown, field: string) => {
  if (!source || typeof source !== 'object') return 0;
  const value = (source as Record<string, unknown>)[field];
  return typeof value === 'number' ? value : 0;
};

const getKnownCount = (source: unknown, field: string): number | undefined => {
  if (!source || typeof source !== 'object') return undefined;
  const value = (source as Record<string, unknown>)[field];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
};

type UnitOrderConfig = (typeof UNIT_ORDER_CONFIGS)[number];
type CombatUnitStats = NonNullable<ICombatUnits['stats']>;

const isUnitOrderEnabled = (
  config: UnitOrderConfig,
  titleBuilding: string | undefined,
  idBuilding: number | undefined,
) =>
  config.enabledForBuildingTitle === titleBuilding ||
  ('enabledForBuildingId' in config && config.enabledForBuildingId === idBuilding);

const getMaxUnits = (config: UnitOrderConfig, currentLevel: unknown) =>
  'maxLevelField' in config ? getKnownCount(currentLevel, config.maxLevelField) : undefined;

const getMaxOrderCount = (config: UnitOrderConfig, currentLevel: unknown) => {
  const fallback = 'maxOrderCount' in config ? config.maxOrderCount : undefined;
  if (!('maxOrderCountField' in config)) return fallback;

  return getNumberField(currentLevel, config.maxOrderCountField) || fallback;
};

const getTrainingTimeSec = (config: UnitOrderConfig, currentLevel: unknown) =>
  'trainingTimeField' in config
    ? getNumberField(currentLevel, config.trainingTimeField) || undefined
    : undefined;

const getCombatStatsForConfig = (
  config: UnitOrderConfig,
  unitState: unknown,
) => {
  if (!('combatUnitType' in config) || !unitState || typeof unitState !== 'object') {
    return null;
  }

  const combatUnits = unitState as ICombatUnits;
  return combatUnits.unitType === config.combatUnitType
    ? (combatUnits.stats ?? null)
    : null;
};

const getTrainingCost = (combatUnitStats: CombatUnitStats | null) =>
  combatUnitStats
    ? {
        gold: combatUnitStats.goldCost,
        people: combatUnitStats.peopleCost,
      }
    : undefined;

const getUnitStats = (combatUnitStats: CombatUnitStats | null) => {
  if (combatUnitStats) {
    return {
      attack: combatUnitStats.attack,
      defense: combatUnitStats.defense,
      health: combatUnitStats.health,
      capacity: combatUnitStats.capacity,
    };
  }

  return undefined;
};

// Only enterable buildings of the exact same catalog type.
const getSiblingBuildings = (buildings: PlayerBuilding[], buildingTypeId: number) =>
  buildings
    .filter(building => building.buildingId === buildingTypeId
      && building.level > 0 && !building.isConstructing && !(building.isQueued && building.isNew))
    .sort((a, b) => Number(a.location === BuildingLocation.Township)
      - Number(b.location === BuildingLocation.Township)
      || a.cellPosition - b.cellPosition || a.id.localeCompare(b.id));

const BuildingEnterModal = ({ content }: BuildingEnterModalProps) => {
  const closeModal = useModalStore((state) => state.closeModal);
  const openModal = useModalStore((state) => state.openModal);
  const profile = useAuthStore((s) => s.profile);
  const possession = profile?.possessions?.find(p=>p.active) ?? profile?.possessions?.[0];
  const [openedFor] = useState(()=>({profileId:profile?.id,possessionId:possession?.id}));
  const completedScienceLevels = useScienceStore((s) => s.completedScienceLevels);
  const scienceTree = useScienceStore((s) => s.scienceTree);

  const {
    idBuildingBackend,
    idBuilding,
    titleBuilding,
    lvlBuilding,
    imageUrlBuilding,
    numberCell,
    typeBuilding,
    resourceBuilding,
    typeCell,
    levelsBuilding,
    researchersBuilding,
    spiesBuilding,
    shadowGuardsBuilding,
    combatUnitsBuilding,
  } = content;

  // The circular menu holds a snapshot. Read current server-provided combat stats
  // from the matching building so a science upgrade updates an already open modal.
  const isSpyView = useSpyViewStore(state => state.isViewing);
  const liveBuilding = useBuildingsStore(state => !isSpyView && idBuildingBackend
    ? state.buildings.find(building => building.id === idBuildingBackend && building.buildingId === idBuilding)
    : undefined);
  const buildings = useBuildingsStore(state => state.buildings);
  const siblings = useMemo(() => !isSpyView && idBuildingBackend && idBuilding > 0
    ? getSiblingBuildings(buildings, idBuilding)
    : [], [buildings, idBuilding, idBuildingBackend, isSpyView]);
  const canNavigate = siblings.length > 1 && siblings.some(building => building.id === idBuildingBackend);

  const switchBuilding = (direction: -1 | 1) => {
    if (useSpyViewStore.getState().isViewing || !idBuildingBackend) return;
    // Re-read the live list in case a server update arrived since rendering.
    const candidates = getSiblingBuildings(useBuildingsStore.getState().buildings, idBuilding);
    const index = candidates.findIndex(building => building.id === idBuildingBackend);
    if (index < 0 || candidates.length < 2) return;
    const target = candidates[(index + direction + candidates.length) % candidates.length];
    const nextContent: ICircularMenuContent = {
      ...content,
      idBuildingBackend: target.id,
      lvlBuilding: target.level,
      numberCell: target.cellPosition,
      typeCell: target.location,
      isConstructing: target.isConstructing,
      isQueued: target.isQueued,
      researchersBuilding: target.researchers,
      spiesBuilding: target.spies,
      shadowGuardsBuilding: target.shadowGuards,
      combatUnitsBuilding: target.combatUnits,
    };
    openModal(
      <BuildingEnterModal content={nextContent} />,
      'default',
      titleBuilding ? `${titleBuilding} [${target.level} ур.]` : undefined,
      useModalStore.getState().modalSize,
    );
  };

  const currentCombatUnits = liveBuilding ? liveBuilding.combatUnits : combatUnitsBuilding;
  const unitStates = useMemo(
    () => ({
      researchers: liveBuilding ? liveBuilding.researchers : researchersBuilding,
      spies: liveBuilding ? liveBuilding.spies : spiesBuilding,
      shadowGuards: liveBuilding ? liveBuilding.shadowGuards : shadowGuardsBuilding,
      combatUnits: currentCombatUnits,
    }),
    [liveBuilding, researchersBuilding, spiesBuilding, shadowGuardsBuilding, currentCombatUnits],
  );

  const currentBuildingLevel = liveBuilding?.level ?? lvlBuilding;
  const currentLevel = useMemo(
    () => levelsBuilding?.find((lvl) => lvl.level === currentBuildingLevel),
    [levelsBuilding, currentBuildingLevel],
  );

  const effectiveExtractionSpeed = useMemo(() => {
    const baseSpeed = currentLevel?.extractionSpeedPerHour ?? 0;
    if (!resourceBuilding || baseSpeed <= 0) return baseSpeed;

    const scienceId = RESOURCE_PRODUCTION_SCIENCE[resourceBuilding];
    const resourceBonus = getScienceBonus(completedScienceLevels, scienceId, {
      1: 0.03,
      2: 0.06,
    });
    const settlementBonus =
      typeCell === BuildingLocation.Township
        ? getScienceBonus(
            completedScienceLevels,
            SETTLEMENT_CONSTRUCTION_SCIENCE_ID,
            SETTLEMENT_PRODUCTION_BONUS_BY_LEVEL,
          )
        : 0;

    return baseSpeed * (1 + resourceBonus) * (1 + settlementBonus);
  }, [
    currentLevel?.extractionSpeedPerHour,
    completedScienceLevels,
    resourceBuilding,
    typeCell,
  ]);

  const effectiveScienceProduction = useMemo(() => {
    const baseProduction = currentLevel?.sciencePerHour ?? 0;
    if (baseProduction <= 0 || typeCell !== BuildingLocation.Township) {
      return baseProduction;
    }

    const settlementBonus = getScienceBonus(
      completedScienceLevels,
      SETTLEMENT_CONSTRUCTION_SCIENCE_ID,
      SETTLEMENT_PRODUCTION_BONUS_BY_LEVEL,
    );

    return baseProduction * (1 + settlementBonus);
  }, [currentLevel?.sciencePerHour, completedScienceLevels, typeCell]);

  const effectiveStorageCapacity = useMemo(() => {
    const baseCapacity = currentLevel?.capacity ?? 0;
    if (baseCapacity <= 0) return baseCapacity;

    const bonus = getScienceEffectPercent(
      scienceTree,
      WAREHOUSE_LOGISTICS_SCIENCE_ID,
      completedScienceLevels[WAREHOUSE_LOGISTICS_SCIENCE_ID] ?? 0,
    );

    return baseCapacity * (1 + bonus);
  }, [currentLevel?.capacity, completedScienceLevels, scienceTree]);

  const activeUnitOrderConfigs = useMemo(
    () =>
      UNIT_ORDER_CONFIGS.filter((config) =>
        isUnitOrderEnabled(config, titleBuilding, idBuilding),
      ),
    [titleBuilding, idBuilding],
  );

  const central = idBuilding === 0;
  const image = imageUrlBuilding || (central && currentBuildingLevel >= 1 && currentBuildingLevel <= 5
    ? `/assets/buildings/Main/Главное здание - ${currentBuildingLevel} Уровень 1 Раса.webp` : undefined);
  return (
    <div className={styles.ModalEnterBuilding} data-central={central || undefined}>
      <h2>
        {titleBuilding} [{currentBuildingLevel} ур]
      </h2>

      <div className={styles.ModalEnterBuilding__visual}>
        {canNavigate && (
          <button type="button" className={styles.ModalEnterBuilding__navigation}
            onClick={() => switchBuilding(-1)} aria-label="Предыдущее здание" title="Предыдущее здание этого типа">
            <ChevronLeft size={32} strokeWidth={2.5} aria-hidden="true" />
          </button>
        )}
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            className={styles.ModalEnterBuilding__img}
          />
        ) : (
          <div className={styles.ModalEnterBuilding__placeholder}>
            <Castle size={55} strokeWidth={1.2} aria-hidden="true" />
            <span>Изображение здания из игры</span>
          </div>
        )}
        {canNavigate && (
          <button type="button" className={styles.ModalEnterBuilding__navigation}
            onClick={() => switchBuilding(1)} aria-label="Следующее здание" title="Следующее здание этого типа">
            <ChevronRight size={32} strokeWidth={2.5} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className={styles.ModalEnterBuilding__cellsNumber} aria-live="polite">
        <MapPin size={18} aria-hidden="true" />
        Ячейка {numberCell}{typeCell === BuildingLocation.Township ? ' · Посёлок' : ''}
      </div>

      {central && !isSpyView && (openedFor.profileId !== undefined && openedFor.possessionId !== undefined &&
        openedFor.profileId === profile?.id && openedFor.possessionId === possession?.id
        ? <WarehousePanel profileId={openedFor.profileId} possessionId={openedFor.possessionId}/>
        : <p role="status">Владение изменилось. Откройте центральное здание заново.</p>)}

      <ExtractionInfo
        typeBuilding={typeBuilding}
        extractionSpeedPerHour={effectiveExtractionSpeed}
        sciencePerHour={effectiveScienceProduction}
        numberOfWorkers={currentLevel?.numberOfWorkers ?? 0}
      />

      <StorageInfo titleBuilding={titleBuilding} capacity={effectiveStorageCapacity} />

      <HomeInfo
        titleBuilding={titleBuilding}
        accommodatesPeople={currentLevel?.accommodatesPeople ?? 0}
        populationGrowth={currentLevel?.populationGrowth ?? 0}
      />

      {activeUnitOrderConfigs.map((config) => {
        const unitState = unitStates[config.unitStateKey];
        const combatUnitStats = getCombatStatsForConfig(config, unitState);

        return (
          <UnitOrder
            key={`${idBuildingBackend}-${config.unitStateKey}-${config.orderEndpoint}`}
            profile={profile}
            buildingId={idBuildingBackend}
            maxUnits={getMaxUnits(config, currentLevel)}
            maxOrderCount={getMaxOrderCount(config, currentLevel)}
            unlimitedUnits={'unlimitedUnits' in config ? config.unlimitedUnits : undefined}
            trainingTimeSec={getTrainingTimeSec(config, currentLevel)}
            aliveUnits={getKnownCount(unitState, config.aliveField)}
            trainingUnits={getNumberField(unitState, config.trainingField)}
            trainingReadyAt={getNumberField(unitState, config.nextReadyAtField)}
            unitStateKey={config.unitStateKey}
            troopType={'combatUnitType' in config ? config.combatUnitType :
              config.unitStateKey === 'spies' ? 'spy' : config.unitStateKey === 'shadowGuards' ? 'shadowGuard' : undefined}
            fields={{
              alive: config.aliveField,
              training: config.trainingField,
              nextReadyAt: config.nextReadyAtField,
            }}
            orderEndpoint={config.orderEndpoint}
            unitTitle={config.unitTitle}
            imageUrl={'imageUrl' in config ? config.imageUrl : getTroopPresentation('combatUnitType' in config ? config.combatUnitType : 'spy')?.imageUrl ?? ''}
            trainingCost={getTrainingCost(combatUnitStats)}
            unitLevel={combatUnitStats && Number.isSafeInteger(combatUnitStats.unitLevel) && combatUnitStats.unitLevel > 0
              ? combatUnitStats.unitLevel : undefined}
            stats={getUnitStats(combatUnitStats)}
          />
        );
      })}

      <div className={styles.ModalEnterBuilding__btns}>
        <Button type="small" tone="success" onClick={closeModal}>
          ОК
        </Button>
      </div>
    </div>
  );
};

export default BuildingEnterModal;

type ExtractionInfoProps = {
  typeBuilding: TypeBuilding | undefined;
  extractionSpeedPerHour: number;
  sciencePerHour: number;
  numberOfWorkers: number;
};

const ExtractionInfo = ({
  typeBuilding,
  extractionSpeedPerHour,
  sciencePerHour,
  numberOfWorkers,
}: ExtractionInfoProps) => {
  if (typeBuilding !== TypeBuilding.Extraction) return null;

  return (
    <div className={styles.ModalEnterBuilding__infoBlock}>
      {sciencePerHour > 0 ? (
        <p className="detail-row">
          <FlaskConical size={20} aria-hidden="true" /> Производит науку:{' '}
          {formatBuildingValue(sciencePerHour)} / час
        </p>
      ) : (
        <p className="detail-row">
          <Pickaxe size={20} aria-hidden="true" /> Добывает:{' '}
          {formatBuildingValue(extractionSpeedPerHour)} / час
        </p>
      )}
      <p className="detail-row"><Users size={20} aria-hidden="true" /> Работает людей: {numberOfWorkers}</p>
    </div>
  );
};

type StorageInfoProps = {
  titleBuilding: string | undefined;
  capacity: number;
};

const StorageInfo = ({ titleBuilding, capacity }: StorageInfoProps) => {
  if (titleBuilding !== 'Склад' || capacity <= 0) return null;

  return (
    <div className={styles.ModalEnterBuilding__infoBlock}>
      <p><Warehouse size={20} aria-hidden="true" /> Вмещает ресурсы: {formatBuildingValue(capacity)}</p>
    </div>
  );
};

type HomeInfoProps = {
  titleBuilding: string | undefined;
  accommodatesPeople: number;
  populationGrowth: number;
};

const HomeInfo = ({
  titleBuilding,
  accommodatesPeople,
  populationGrowth,
}: HomeInfoProps) => {
  if (titleBuilding !== 'Жилище') return null;

  return (
    <div className={styles.ModalEnterBuilding__infoBlock}>
      <p><Home size={20} aria-hidden="true" /> Жилых мест: {accommodatesPeople}</p>
      <p><Gem size={20} aria-hidden="true" /> Прирост: {populationGrowth} / час</p>
    </div>
  );
};
