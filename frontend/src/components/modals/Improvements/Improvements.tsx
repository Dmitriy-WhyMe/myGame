import { useCallback, useMemo, useState } from 'react';

import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { useModalStore, useBuildingsStore, usePeopleStore } from '@/store/stores';
import { useResources } from '@/store/useResourcesStore';
import useScienceStore from '@/store/useScienceStore';

import { Button } from '@/components/ui/button/Button';

import styles from './Improvements.module.sass';

import { BuildingLevel, BuildingLocation, TypeBuilding } from '@/types/GlobalTypes';
import { translateResource } from '@/helpers/translateResource';
import { ResourceType } from '@/types/ResourceTypes';

interface ImprovementsProps {
  CircularMenuContent: ICircularMenuContent;
}

const CENTRAL_BUILDING_TEMPLATE_ID = 0;
const WAREHOUSE_LOGISTICS_SCIENCE_ID = 'economic-warehouse-logistics';
const SETTLEMENT_CONSTRUCTION_SCIENCE_ID = 'city-settlement-construction';

const RESOURCE_PRODUCTION_SCIENCE: Record<ResourceType, string> = {
  [ResourceType.Gold]: 'economic-merchantship',
  [ResourceType.Wood]: 'economic-woodworking',
  [ResourceType.Ore]: 'economic-ore-sorting',
};

type UpgradeMode = 'now' | 'queue';

const toNeed = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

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

const formatDuration = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  const total = Math.ceil(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}м ${s.toString().padStart(2, '0')}с` : `${s}с`;
};

const Improvements = ({ CircularMenuContent }: ImprovementsProps) => {
  const closeModal = useModalStore((s) => s.closeModal);

  const { gold, wood, ore, upgradeBuilding } = useResources();

  const buildings = useBuildingsStore((s) => s.buildings);
  const getBuildingFromCatalog = useBuildingsStore((s) => s.getBuildingFromCatalog);
  const getConstructionCost = useBuildingsStore((s) => s.getConstructionCost);

  // ✅ NEW: берем speedMultiplier и free people
  const constructionSpeedMultiplier = useBuildingsStore(
    (s) => s.constructionSpeedMultiplier,
  );
  const freePeople = usePeopleStore((s) => s.free);
  const completedScienceLevels = useScienceStore((s) => s.completedScienceLevels);
  const scienceTree = useScienceStore((s) => s.scienceTree);

  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const templateBuildingId = CircularMenuContent.idBuilding;
  const currentLevel = CircularMenuContent.lvlBuilding;
  const nextLevel = currentLevel + 1;

  const catalogBuilding = useMemo(
    () => getBuildingFromCatalog(templateBuildingId),
    [getBuildingFromCatalog, templateBuildingId],
  );

  const cost = useMemo(
    () => getConstructionCost(templateBuildingId, nextLevel),
    [getConstructionCost, templateBuildingId, nextLevel],
  );

  const hasEnoughResources = useMemo(() => {
    const needGold = toNeed(cost[ResourceType.Gold]);
    const needWood = toNeed(cost[ResourceType.Wood]);
    const needOre = toNeed(cost[ResourceType.Ore]);
    return gold >= needGold && wood >= needWood && ore >= needOre;
  }, [cost, gold, wood, ore]);

  const canUpgradeByLevel = useMemo(() => {
    if (!catalogBuilding) return false;

    const maxFromMenu = CircularMenuContent.maxLevelBuilding;
    if (typeof maxFromMenu === 'number' && nextLevel > maxFromMenu) return false;

    if (
      typeof catalogBuilding.maxLevel === 'number' &&
      nextLevel > catalogBuilding.maxLevel
    ) {
      return false;
    }

    const levels = catalogBuilding.levels;
    return Array.isArray(levels) && Boolean(levels[nextLevel - 1]);
  }, [catalogBuilding, CircularMenuContent.maxLevelBuilding, nextLevel]);

  const resolvePlayerBuildingId = useCallback((): string | null => {
    if (CircularMenuContent.idBuildingBackend) {
      return CircularMenuContent.idBuildingBackend;
    }

    if (templateBuildingId === CENTRAL_BUILDING_TEMPLATE_ID) {
      return (
        buildings.find((b) => b.buildingId === CENTRAL_BUILDING_TEMPLATE_ID)?.id ?? null
      );
    }

    const location = CircularMenuContent.typeCell as BuildingLocation | undefined;
    const cellPosition = CircularMenuContent.numberCell;

    if (!location) return null;
    if (cellPosition == null || cellPosition <= 0) return null;

    return (
      buildings.find(
        (b) =>
          b.location === location &&
          b.cellPosition === cellPosition &&
          b.buildingId === templateBuildingId,
      )?.id ?? null
    );
  }, [
    buildings,
    CircularMenuContent.numberCell,
    CircularMenuContent.typeCell,
    CircularMenuContent.idBuildingBackend,
    templateBuildingId,
  ]);

  const validateUpgrade = useCallback(
    (mode: UpgradeMode): string | null => {
      if (!catalogBuilding) return 'Не найдено здание в каталоге';
      if (!canUpgradeByLevel) return 'Нельзя улучшить: достигнут максимальный уровень';
      if (mode === 'now' && !hasEnoughResources) {
        return 'Недостаточно ресурсов для улучшения';
      }

      const playerBuildingId = resolvePlayerBuildingId();
      if (!playerBuildingId) return 'Не удалось найти построенное здание';

      return null;
    },
    [catalogBuilding, canUpgradeByLevel, hasEnoughResources, resolvePlayerBuildingId],
  );

  const handleUpgrade = useCallback(
    async (mode: UpgradeMode) => {
      setErrorText(null);

      const err = validateUpgrade(mode);
      if (err) {
        setErrorText(err);
        return;
      }

      const playerBuildingId = resolvePlayerBuildingId();
      if (!playerBuildingId) {
        setErrorText('Не удалось найти построенное здание');
        return;
      }

      try {
        setIsLoading(true);
        const res = await upgradeBuilding(playerBuildingId);

        if (!res.success) {
          setErrorText(res.error ?? 'Ошибка улучшения');
          return;
        }

        closeModal();
      } finally {
        setIsLoading(false);
      }
    },
    [closeModal, resolvePlayerBuildingId, upgradeBuilding, validateUpgrade],
  );

  const title = CircularMenuContent.titleBuilding ?? 'Улучшение';

  const rawPrevLevelData = catalogBuilding?.levels?.[currentLevel - 1];
  const rawNextLevelData = catalogBuilding?.levels?.[nextLevel - 1];

  const getEffectiveExtractionSpeed = useCallback(
    (levelData: BuildingLevel | undefined) => {
      const baseSpeed = levelData?.extractionSpeedPerHour ?? 0;
      const resourceType = catalogBuilding?.resource;
      if (!resourceType || baseSpeed <= 0) return baseSpeed;

      const resourceScienceId = RESOURCE_PRODUCTION_SCIENCE[resourceType];
      const resourceBonus = getScienceBonus(
        completedScienceLevels,
        resourceScienceId,
        {
          1: 0.03,
          2: 0.06,
        },
      );
      const settlementBonus =
        CircularMenuContent.typeCell === BuildingLocation.Township
          ? getScienceBonus(
              completedScienceLevels,
              SETTLEMENT_CONSTRUCTION_SCIENCE_ID,
              {
                2: 0.1,
                3: 0.2,
                4: 0.3,
              },
            )
          : 0;

      return baseSpeed * (1 + resourceBonus) * (1 + settlementBonus);
    },
    [catalogBuilding?.resource, completedScienceLevels, CircularMenuContent.typeCell],
  );

  const getEffectiveStorageCapacity = useCallback(
    (levelData: BuildingLevel | undefined) => {
      const baseCapacity = levelData?.capacity ?? 0;
      if (baseCapacity <= 0) return baseCapacity;

      const bonus = getScienceEffectPercent(
        scienceTree,
        WAREHOUSE_LOGISTICS_SCIENCE_ID,
        completedScienceLevels[WAREHOUSE_LOGISTICS_SCIENCE_ID] ?? 0,
      );

      return baseCapacity * (1 + bonus);
    },
    [completedScienceLevels, scienceTree],
  );

  const prevLevelData = useMemo(
    () =>
      rawPrevLevelData
        ? {
            ...rawPrevLevelData,
            extractionSpeedPerHour:
              catalogBuilding?.type === TypeBuilding.Extraction
                ? getEffectiveExtractionSpeed(rawPrevLevelData)
                : rawPrevLevelData.extractionSpeedPerHour,
            capacity:
              title === 'РЎРєР»Р°Рґ'
                ? getEffectiveStorageCapacity(rawPrevLevelData)
                : rawPrevLevelData.capacity,
          }
        : undefined,
    [
      catalogBuilding?.type,
      getEffectiveExtractionSpeed,
      getEffectiveStorageCapacity,
      rawPrevLevelData,
      title,
    ],
  );

  const nextLevelData = useMemo(
    () =>
      rawNextLevelData
        ? {
            ...rawNextLevelData,
            extractionSpeedPerHour:
              catalogBuilding?.type === TypeBuilding.Extraction
                ? getEffectiveExtractionSpeed(rawNextLevelData)
                : rawNextLevelData.extractionSpeedPerHour,
            capacity:
              title === 'РЎРєР»Р°Рґ'
                ? getEffectiveStorageCapacity(rawNextLevelData)
                : rawNextLevelData.capacity,
          }
        : undefined,
    [
      catalogBuilding?.type,
      getEffectiveExtractionSpeed,
      getEffectiveStorageCapacity,
      rawNextLevelData,
      title,
    ],
  );

  const buildError = useMemo(() => {
    if (!canUpgradeByLevel) return 'Нельзя улучшить: Достигнут максимальный уровень';
    if (!hasEnoughResources) return 'Недостаточно ресурсов для улучшения';
    return undefined;
  }, [canUpgradeByLevel, hasEnoughResources]);

  const renderCost = useMemo(() => {
    if (!catalogBuilding || !canUpgradeByLevel) return null;

    const g = toNeed(cost[ResourceType.Gold]);
    const w = toNeed(cost[ResourceType.Wood]);
    const o = toNeed(cost[ResourceType.Ore]);

    return (
      <p className={styles.info}>
        Необходимо для улучшения:
        {g > 0 && <span>Золото: {g}</span>}
        {w > 0 && <span>Дерево: {w}</span>}
        {o > 0 && <span>Камень: {o}</span>}
      </p>
    );
  }, [catalogBuilding, canUpgradeByLevel, cost]);

  const buildersInfo = useMemo(() => {
    if (!catalogBuilding || !canUpgradeByLevel) return null;

    const required = toNeed(cost.population);
    if (required <= 0) return null;

    const lvl = nextLevelData as BuildingLevel;

    const baseSec =
      (typeof lvl?.upgradeTimeSec === 'number' ? lvl.upgradeTimeSec : undefined) ?? 0;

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
          Время улучшения: {timeText}{' '}
          {willAssign > 0 && baseSec > 0 && (
            <span>(Базовое: {formatDuration(baseSec)})</span>
          )}
        </p>
      </>
    );
  }, [
    catalogBuilding,
    canUpgradeByLevel,
    cost.population,
    nextLevelData,
    freePeople,
    constructionSpeedMultiplier,
  ]);

  const canShowNext = Boolean(canUpgradeByLevel && nextLevelData);

  return (
    <div className={styles.modal}>
      <h4>{title}</h4>

      {catalogBuilding?.type === TypeBuilding.Main && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>{'Размер склада: ' + prevLevelData?.capacity}</p>
              <p>{'Вместимость жилищ: ' + prevLevelData?.accommodatesPeople}</p>
              <p>
                {'Прирост населения: ' +
                  (prevLevelData as BuildingLevel)?.populationGrowth +
                  ' в/час'}
              </p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>{'Размер склада: ' + nextLevelData?.capacity}</p>
                <p>{'Вместимость жилищ: ' + nextLevelData?.accommodatesPeople}</p>
                <p>
                  {'Прирост населения: ' + nextLevelData?.populationGrowth + ' в/час'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {catalogBuilding?.type === TypeBuilding.Extraction && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>
                {translateResource(catalogBuilding.resource)}{' '}
                {prevLevelData?.extractionSpeedPerHour} в/час
              </p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>
                  {translateResource(catalogBuilding.resource)}{' '}
                  {nextLevelData?.extractionSpeedPerHour} в/час
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {title === 'Склад' && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>{'Вмещает ' + getEffectiveStorageCapacity(rawPrevLevelData)}</p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>{'Вмещает ' + getEffectiveStorageCapacity(rawNextLevelData)}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {title === 'Жилище' && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>{'Вмещает ' + prevLevelData?.accommodatesPeople + ' жителей'}</p>
              <p>{'Прирост жителей ' + prevLevelData?.populationGrowth + ' в/час'}</p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>{'Вмещает ' + nextLevelData?.accommodatesPeople + ' жителей'}</p>
                <p>{'Прирост жителей ' + nextLevelData?.populationGrowth + ' в/час'}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {title === 'Исследовательский корпус' && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>{'Количество исследователей: ' + prevLevelData?.numberResearchers}</p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>{'Количество исследователей: ' + nextLevelData?.numberResearchers}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {title === 'Шпионская гильдия' && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>{'Количество шпионов: ' + prevLevelData?.numberSpies}</p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>{'Количество шпионов: ' + nextLevelData?.numberSpies}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {title === 'Штаб Теневой стражи' && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>{'Количество антишпионов: ' + prevLevelData?.numberShadowGuards}</p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>{'Количество антишпионов: ' + nextLevelData?.numberShadowGuards}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {catalogBuilding?.type === TypeBuilding.Combat && (
        <div className={styles.items}>
          <div className={styles.item}>
            <p>Уровень {currentLevel}</p>
            <div className={styles.infoUpdage}>
              <p>{'Макс. заказ: ' + (prevLevelData?.maxUnitOrderCount ?? 0)}</p>
              <p>
                {'Обучение: ' +
                  formatDuration(prevLevelData?.unitTrainingTimeSec ?? 0)}
              </p>
            </div>
          </div>

          {canShowNext && (
            <div className={styles.item}>
              <p>Уровень {nextLevel}</p>
              <div className={styles.infoUpdage}>
                <p>{'Макс. заказ: ' + (nextLevelData?.maxUnitOrderCount ?? 0)}</p>
                <p>
                  {'Обучение: ' +
                    formatDuration(nextLevelData?.unitTrainingTimeSec ?? 0)}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {renderCost}
      {buildersInfo}

      {buildError && <p className={styles.warning}>{buildError}</p>}
      {errorText && <p className={styles.warning}>{errorText}</p>}

      {canUpgradeByLevel && (
        <div className={styles.btns}>
          <Button
            type="small"
            onClick={() => handleUpgrade('now')}
            disabled={isLoading || !hasEnoughResources}
          >
            Улучшить
          </Button>

          <Button
            type="small"
            onClick={() => handleUpgrade('queue')}
            disabled={isLoading}
          >
            В&nbsp;очередь
          </Button>

          <Button type="small" onClick={closeModal} disabled={isLoading}>
            Отмена
          </Button>
        </div>
      )}
    </div>
  );
};

export default Improvements;


