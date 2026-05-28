import { useMemo } from 'react';
import { useAuthStore, useModalStore } from '@/store/stores';
import useScienceStore from '@/store/useScienceStore';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';
import { BuildingLocation, TypeBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';
import UnitOrder from './UnitOrder';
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

const UNIT_ORDER_CONFIGS = [
  {
    enabledForBuildingTitle: 'Исследовательский корпус',
    unitStateKey: 'researchers',
    maxLevelField: 'numberResearchers',
    aliveField: 'aliveResearchers',
    trainingField: 'trainingInProgress',
    nextReadyAtField: 'nextReadyAt',
    orderEndpoint: '/api/game/buildings/researchers/order',
    unitTitle: 'Исследователь',
    imageUrl: '/assets/units/Исследователь-1-Раса.png',
  },
  {
    enabledForBuildingTitle: 'Шпионская гильдия',
    unitStateKey: 'spies',
    maxLevelField: 'numberSpies',
    aliveField: 'aliveSpies',
    trainingField: 'trainingInProgress',
    nextReadyAtField: 'nextReadyAt',
    orderEndpoint: '/api/game/buildings/spies/order',
    unitTitle: 'Шпион',
    imageUrl: '/assets/units/Шпион-1-Раса.png',
  },
  {
    enabledForBuildingTitle: 'Штаб Теневой стражи',
    unitStateKey: 'shadowGuards',
    maxLevelField: 'numberShadowGuards',
    aliveField: 'aliveShadowGuards',
    trainingField: 'trainingInProgress',
    nextReadyAtField: 'nextReadyAt',
    orderEndpoint: '/api/game/buildings/shadow-guards/order',
    unitTitle: 'Теневой страж',
    imageUrl: '/assets/units/Шпион-1-Раса.png',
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

const formatBuildingValue = (value: number) =>
  Number.isInteger(value) ? value : Math.round(value * 100) / 100;

const getNumberField = (source: unknown, field: string) => {
  if (!source || typeof source !== 'object') return 0;
  const value = (source as Record<string, unknown>)[field];
  return typeof value === 'number' ? value : 0;
};

const BuildingEnterModal = ({ content }: BuildingEnterModalProps) => {
  const closeModal = useModalStore((state) => state.closeModal);
  const profile = useAuthStore((s) => s.profile);
  const completedScienceLevels = useScienceStore((s) => s.completedScienceLevels);
  const scienceTree = useScienceStore((s) => s.scienceTree);

  const {
    idBuildingBackend,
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
  } = content;

  const unitStates = useMemo(
    () => ({
      researchers: researchersBuilding,
      spies: spiesBuilding,
      shadowGuards: shadowGuardsBuilding,
    }),
    [researchersBuilding, spiesBuilding, shadowGuardsBuilding],
  );

  const currentLevel = useMemo(
    () => levelsBuilding?.find((lvl) => lvl.level === lvlBuilding),
    [levelsBuilding, lvlBuilding],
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
        ? getScienceBonus(completedScienceLevels, SETTLEMENT_CONSTRUCTION_SCIENCE_ID, {
            2: 0.1,
            3: 0.2,
            4: 0.3,
          })
        : 0;

    return baseSpeed * (1 + resourceBonus) * (1 + settlementBonus);
  }, [
    currentLevel?.extractionSpeedPerHour,
    completedScienceLevels,
    resourceBuilding,
    typeCell,
  ]);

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

  return (
    <div className={styles.ModalEnterBuilding}>
      <h2>
        {titleBuilding} [{lvlBuilding} ур]
      </h2>

      {imageUrlBuilding && (
        <img
          src={imageUrlBuilding}
          alt=""
          loading="lazy"
          className={styles.ModalEnterBuilding__img}
        />
      )}

      <div className={styles.ModalEnterBuilding__cellsNumber}>Ячейка {numberCell}</div>

      <ExtractionInfo
        typeBuilding={typeBuilding}
        extractionSpeedPerHour={effectiveExtractionSpeed}
        numberOfWorkers={currentLevel?.numberOfWorkers ?? 0}
      />

      <StorageInfo titleBuilding={titleBuilding} capacity={effectiveStorageCapacity} />

      <HomeInfo
        titleBuilding={titleBuilding}
        accommodatesPeople={currentLevel?.accommodatesPeople ?? 0}
        populationGrowth={currentLevel?.populationGrowth ?? 0}
      />

      {UNIT_ORDER_CONFIGS.filter(
        (config) => config.enabledForBuildingTitle === titleBuilding,
      ).map((config) => {
        const unitState = unitStates[config.unitStateKey];

        return (
          <UnitOrder
            key={config.unitStateKey}
            profile={profile}
            buildingId={idBuildingBackend}
            maxUnits={getNumberField(currentLevel, config.maxLevelField)}
            aliveUnits={getNumberField(unitState, config.aliveField)}
            trainingUnits={getNumberField(unitState, config.trainingField)}
            trainingReadyAt={getNumberField(unitState, config.nextReadyAtField)}
            unitStateKey={config.unitStateKey}
            fields={{
              alive: config.aliveField,
              training: config.trainingField,
              nextReadyAt: config.nextReadyAtField,
            }}
            orderEndpoint={config.orderEndpoint}
            unitTitle={config.unitTitle}
            imageUrl={config.imageUrl}
          />
        );
      })}

      <div className={styles.ModalEnterBuilding__btns}>
        <Button type="small" onClick={closeModal}>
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
  numberOfWorkers: number;
};

const ExtractionInfo = ({
  typeBuilding,
  extractionSpeedPerHour,
  numberOfWorkers,
}: ExtractionInfoProps) => {
  if (typeBuilding !== TypeBuilding.Extraction) return null;

  return (
    <div className={styles.ModalEnterBuilding__infoBlock}>
      <p>Добывает: {formatBuildingValue(extractionSpeedPerHour)} / час</p>
      <p>Работает людей: {numberOfWorkers}</p>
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
      <p>Вмещает ресурсы: {formatBuildingValue(capacity)}</p>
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
      <p>Жилых мест: {accommodatesPeople}</p>
      <p>Прирост: {populationGrowth} / час</p>
    </div>
  );
};
