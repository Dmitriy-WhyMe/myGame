import { useCallback, useMemo, useState } from 'react';
import {
  Castle,
  ChevronRight,
  Coins,
  FlaskConical,
  Hammer,
  Hourglass,
  Mountain,
  TrendingUp,
  Trees,
  Users,
} from 'lucide-react';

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
const SETTLEMENT_PRODUCTION_BONUS_BY_LEVEL = {
  2: 0.1,
  3: 0.2,
  4: 0.3,
};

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

const formatBuildingValue = (value: number) => Math.trunc(value);

const formatDuration = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  const total = Math.ceil(sec);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0
    ? `${minutes}м ${seconds.toString().padStart(2, '0')}с`
    : `${seconds}с`;
};

const Improvements = ({ CircularMenuContent }: ImprovementsProps) => {
  const closeModal = useModalStore((s) => s.closeModal);

  const { gold, wood, ore, upgradeBuilding } = useResources();

  const buildings = useBuildingsStore((s) => s.buildings);
  const getBuildingFromCatalog = useBuildingsStore((s) => s.getBuildingFromCatalog);
  const getConstructionCost = useBuildingsStore((s) => s.getConstructionCost);

  // вњ… NEW: Р±РµСЂРµРј speedMultiplier Рё free people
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
      if (!catalogBuilding) return 'РќРµ РЅР°Р№РґРµРЅРѕ Р·РґР°РЅРёРµ РІ РєР°С‚Р°Р»РѕРіРµ';
      if (!canUpgradeByLevel)
        return 'РќРµР»СЊР·СЏ СѓР»СѓС‡С€РёС‚СЊ: РґРѕСЃС‚РёРіРЅСѓС‚ РјР°РєСЃРёРјР°Р»СЊРЅС‹Р№ СѓСЂРѕРІРµРЅСЊ';
      if (mode === 'now' && !hasEnoughResources) {
        return 'РќРµРґРѕСЃС‚Р°С‚РѕС‡РЅРѕ СЂРµСЃСѓСЂСЃРѕРІ РґР»СЏ СѓР»СѓС‡С€РµРЅРёСЏ';
      }

      const playerBuildingId = resolvePlayerBuildingId();
      if (!playerBuildingId)
        return 'РќРµ СѓРґР°Р»РѕСЃСЊ РЅР°Р№С‚Рё РїРѕСЃС‚СЂРѕРµРЅРЅРѕРµ Р·РґР°РЅРёРµ';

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
        setErrorText(
          'РќРµ СѓРґР°Р»РѕСЃСЊ РЅР°Р№С‚Рё РїРѕСЃС‚СЂРѕРµРЅРЅРѕРµ Р·РґР°РЅРёРµ',
        );
        return;
      }

      try {
        setIsLoading(true);
        const res = await upgradeBuilding(playerBuildingId);

        if (!res.success) {
          setErrorText(res.error ?? 'РћС€РёР±РєР° СѓР»СѓС‡С€РµРЅРёСЏ');
          return;
        }

        closeModal();
      } finally {
        setIsLoading(false);
      }
    },
    [closeModal, resolvePlayerBuildingId, upgradeBuilding, validateUpgrade],
  );

  const title = CircularMenuContent.titleBuilding ?? 'РЈР»СѓС‡С€РµРЅРёРµ';

  const rawPrevLevelData = catalogBuilding?.levels?.[currentLevel - 1];
  const rawNextLevelData = catalogBuilding?.levels?.[nextLevel - 1];

  const getEffectiveExtractionSpeed = useCallback(
    (levelData: BuildingLevel | undefined) => {
      const baseSpeed = levelData?.extractionSpeedPerHour ?? 0;
      const resourceType = catalogBuilding?.resource;
      if (!resourceType || baseSpeed <= 0) return baseSpeed;

      const resourceScienceId = RESOURCE_PRODUCTION_SCIENCE[resourceType];
      const resourceBonus = getScienceBonus(completedScienceLevels, resourceScienceId, {
        1: 0.03,
        2: 0.06,
      });
      const settlementBonus =
        CircularMenuContent.typeCell === BuildingLocation.Township
          ? getScienceBonus(
              completedScienceLevels,
              SETTLEMENT_CONSTRUCTION_SCIENCE_ID,
              SETTLEMENT_PRODUCTION_BONUS_BY_LEVEL,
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

  const getEffectiveScienceProduction = useCallback(
    (levelData: BuildingLevel | undefined) => {
      const baseProduction = levelData?.sciencePerHour ?? 0;
      if (
        baseProduction <= 0 ||
        CircularMenuContent.typeCell !== BuildingLocation.Township
      ) {
        return baseProduction;
      }

      const settlementBonus = getScienceBonus(
        completedScienceLevels,
        SETTLEMENT_CONSTRUCTION_SCIENCE_ID,
        SETTLEMENT_PRODUCTION_BONUS_BY_LEVEL,
      );

      return baseProduction * (1 + settlementBonus);
    },
    [completedScienceLevels, CircularMenuContent.typeCell],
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
            sciencePerHour: getEffectiveScienceProduction(rawPrevLevelData),
            capacity:
              title === 'РЎРєР»Р°Рґ'
                ? getEffectiveStorageCapacity(rawPrevLevelData)
                : rawPrevLevelData.capacity,
          }
        : undefined,
    [
      catalogBuilding?.type,
      getEffectiveExtractionSpeed,
      getEffectiveScienceProduction,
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
            sciencePerHour: getEffectiveScienceProduction(rawNextLevelData),
            capacity:
              title === 'РЎРєР»Р°Рґ'
                ? getEffectiveStorageCapacity(rawNextLevelData)
                : rawNextLevelData.capacity,
          }
        : undefined,
    [
      catalogBuilding?.type,
      getEffectiveExtractionSpeed,
      getEffectiveScienceProduction,
      getEffectiveStorageCapacity,
      rawNextLevelData,
      title,
    ],
  );

  const buildError = useMemo(() => {
    if (!canUpgradeByLevel)
      return 'РќРµР»СЊР·СЏ СѓР»СѓС‡С€РёС‚СЊ: Р”РѕСЃС‚РёРіРЅСѓС‚ РјР°РєСЃРёРјР°Р»СЊРЅС‹Р№ СѓСЂРѕРІРµРЅСЊ';
    if (!hasEnoughResources)
      return 'РќРµРґРѕСЃС‚Р°С‚РѕС‡РЅРѕ СЂРµСЃСѓСЂСЃРѕРІ РґР»СЏ СѓР»СѓС‡С€РµРЅРёСЏ';
    return undefined;
  }, [canUpgradeByLevel, hasEnoughResources]);

  const getFeatures = (levelData: BuildingLevel | undefined) => {
    if (!levelData) return [];

    const features: Array<{
      icon: typeof Users;
      label: string;
      value: string;
    }> = [];

    if (typeof levelData.accommodatesPeople === 'number') {
      features.push({
        icon: Users,
        label: 'Вместимость',
        value: `${formatBuildingValue(levelData.accommodatesPeople)} жителей`,
      });
    }

    if (typeof levelData.populationGrowth === 'number') {
      features.push({
        icon: TrendingUp,
        label: 'Прирост жителей',
        value: `${formatBuildingValue(levelData.populationGrowth)} / час`,
      });
    }

    if (typeof levelData.sciencePerHour === 'number' && levelData.sciencePerHour > 0) {
      features.push({
        icon: FlaskConical,
        label: 'Производство науки',
        value: `${formatBuildingValue(levelData.sciencePerHour)} / час`,
      });
    }

    if (
      typeof levelData.extractionSpeedPerHour === 'number' &&
      levelData.extractionSpeedPerHour > 0
    ) {
      features.push({
        icon: TrendingUp,
        label: CircularMenuContent.resourceBuilding
          ? `Добыча: ${translateResource(CircularMenuContent.resourceBuilding)}`
          : 'Производство',
        value: `${formatBuildingValue(levelData.extractionSpeedPerHour)} / час`,
      });
    }

    if (typeof levelData.capacity === 'number' && features.length === 0) {
      features.push({
        icon: Users,
        label: 'Вместимость',
        value: `${formatBuildingValue(levelData.capacity)}`,
      });
    }

    if (typeof levelData.numberResearchers === 'number') {
      features.push({
        icon: Users,
        label: 'Исследователи',
        value: `${levelData.numberResearchers}`,
      });
    }

    if (typeof levelData.numberSpies === 'number') {
      features.push({
        icon: Users,
        label: 'Шпионы',
        value: `${levelData.numberSpies}`,
      });
    }

    if (typeof levelData.numberShadowGuards === 'number') {
      features.push({
        icon: Users,
        label: 'Теневые стражи',
        value: `${levelData.numberShadowGuards}`,
      });
    }

    if (typeof levelData.maxUnitOrderCount === 'number') {
      features.push({
        icon: Users,
        label: 'Максимальный заказ',
        value: `${levelData.maxUnitOrderCount}`,
      });
    }

    return features.slice(0, 2);
  };

  const currentFeatures = getFeatures(prevLevelData);
  const nextFeatures = getFeatures(nextLevelData);
  const requiredBuilders = toNeed(cost.population);
  const assignedBuilders = clamp(
    Math.floor(freePeople || 0),
    0,
    Math.floor(requiredBuilders),
  );
  const baseDurationSec = toNeed(nextLevelData?.upgradeTimeSec);
  const speed = constructionSpeedMultiplier > 0 ? constructionSpeedMultiplier : 1;
  const durationSec =
    assignedBuilders > 0 && requiredBuilders > 0
      ? (baseDurationSec * requiredBuilders) / (assignedBuilders * speed)
      : Number.POSITIVE_INFINITY;
  const goldCost = toNeed(cost[ResourceType.Gold]);
  const woodCost = toNeed(cost[ResourceType.Wood]);
  const stoneCost = toNeed(cost[ResourceType.Ore]);

  const renderFeature = (
    feature: ReturnType<typeof getFeatures>[number],
    previousFeature?: ReturnType<typeof getFeatures>[number],
  ) => {
    const FeatureIcon = feature.icon;
    const value = Number(feature.value.replace(/[^0-9.,-]/g, '').replace(',', '.'));
    const previousValue = previousFeature
      ? Number(previousFeature.value.replace(/[^0-9.,-]/g, '').replace(',', '.'))
      : NaN;
    const delta =
      Number.isFinite(value) && Number.isFinite(previousValue)
        ? value - previousValue
        : 0;
    const displayDelta = Math.trunc(delta);

    return (
      <div className={styles.upgradeFeature}>
        <FeatureIcon size={18} aria-hidden="true" />
        <div>
          <span>{feature.label}</span>
          <strong>{feature.value}</strong>
          {displayDelta !== 0 && (
            <em>
              {displayDelta > 0 ? '+' : ''}
              {displayDelta}
            </em>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={styles.modal}>
      <div className={styles.upgradeLayout}>
        <div className={styles.upgradeEyebrow}>
          <Castle size={17} aria-hidden="true" />
          <span>УЛУЧШЕНИЕ ПОСТРОЙКИ</span>
          <span className={styles.upgradeIndex}>{title}</span>
        </div>

        <div className={styles.upgradeComparison}>
          <section
            className={styles.upgradeLevel}
            aria-label={`Текущий уровень ${currentLevel}`}
          >
            <div className={styles.upgradeLevelLabel}>ТЕКУЩИЙ УРОВЕНЬ</div>
            <div className={styles.upgradeLevelNumber}>
              {currentLevel}
              <small>ур.</small>
            </div>
            {currentFeatures.map((feature) => renderFeature(feature))}
          </section>

          <div className={styles.upgradeArrow} aria-hidden="true">
            <ChevronRight size={27} />
          </div>

          <section
            className={`${styles.upgradeLevel} ${styles.upgradeLevelNext}`}
            aria-label={`Следующий уровень ${nextLevel}`}
          >
            <div className={styles.upgradeLevelLabel}>ПОСЛЕ УЛУЧШЕНИЯ</div>
            <div className={styles.upgradeLevelNumber}>
              {nextLevel}
              <small>ур.</small>
            </div>
            {nextFeatures.map((feature) =>
              renderFeature(
                feature,
                currentFeatures.find(
                  (currentFeature) => currentFeature.label === feature.label,
                ),
              ),
            )}
          </section>
        </div>

        <div className={styles.upgradeBottom}>
          {CircularMenuContent.imageUrlBuilding && (
            <div className={styles.upgradeArt}>
              <img src={CircularMenuContent.imageUrlBuilding} alt={title} />
            </div>
          )}

          <div className={styles.upgradeRequirements}>
            <h3>
              <Hammer size={18} aria-hidden="true" /> Требуется для улучшения
            </h3>
            <div className={styles.upgradeResources}>
              <div>
                <Coins size={19} />
                <span>Золото</span>
                <strong>{goldCost.toLocaleString('ru-RU')}</strong>
              </div>
              <div>
                <Trees size={19} />
                <span>Дерево</span>
                <strong>{woodCost.toLocaleString('ru-RU')}</strong>
              </div>
              <div>
                <Mountain size={19} />
                <span>Камень</span>
                <strong>{stoneCost.toLocaleString('ru-RU')}</strong>
              </div>
            </div>
            <div className={styles.upgradeMetadata}>
              <div>
                <Users size={17} />
                <span>Строители</span>
                <strong>
                  {assignedBuilders} / {requiredBuilders}
                </strong>
              </div>
              <div>
                <Hourglass size={17} />
                <span>Время улучшения</span>
                <strong>
                  {Number.isFinite(durationSec)
                    ? formatDuration(durationSec)
                    : 'Нет свободных строителей'}{' '}
                  <small>(базовое: {formatDuration(baseDurationSec)})</small>
                </strong>
              </div>
            </div>
          </div>
        </div>

        {errorText && (
          <p className={styles.upgradeNotice} role="alert">
            {errorText}
          </p>
        )}

        <div className={styles.btns}>
          <Button
            type="small"
            tone="success"
            onClick={() => handleUpgrade('now')}
            disabled={isLoading || !hasEnoughResources || !canUpgradeByLevel}
          >
            Улучшить
          </Button>
          <Button
            type="small"
            onClick={() => handleUpgrade('queue')}
            disabled={isLoading || !canUpgradeByLevel}
          >
            В очередь
          </Button>
          <Button
            type="small"
            className={styles.subtle}
            onClick={closeModal}
            disabled={isLoading}
          >
            Отмена
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Improvements;
