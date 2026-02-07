import { useEffect, useMemo, useState, useCallback } from 'react';

import useTabs from '@/hooks/useTabs';
import {
  useModalStore,
  useQueueConstructionImprovementsStore,
  useResourcesStore,
  useBuildingsStore,
} from '@/store/stores';
import { ConstructionCost } from '@/store/useBuildingsStore';

import { Button } from '@/components/ui/button/Button';

import styles from './Construction.module.sass';

import { BuildingLocation, TypeBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';

interface IConstructionProps {
  number: number | undefined;
  type: 'township' | 'empty' | 'center' | 'blocked';
}

const EMPTY_COST: ConstructionCost = {};

const toNeed = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const Construction = ({ number, type }: IConstructionProps) => {
  const closeModal = useModalStore((s) => s.closeModal);
  const syncWithBackend = useQueueConstructionImprovementsStore((s) => s.syncWithBackend);

  const { gold, wood, ore, constructBuilding } = useResourcesStore();
  const { getCatalogByType, getConstructionCost, mainBuildingLvl } = useBuildingsStore();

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
    const needGold = toNeed(constructionCost[ResourceType.Gold] ?? constructionCost.gold);
    const needWood = toNeed(constructionCost[ResourceType.Wood] ?? constructionCost.wood);
    const needOre = toNeed(constructionCost[ResourceType.Ore] ?? constructionCost.ore);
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
    const g = toNeed(constructionCost.gold);
    const w = toNeed(constructionCost.wood);
    const o = toNeed(constructionCost.ore);

    return (
      <p>
        Необходимо:
        {g > 0 && <span>Золото: {g}</span>}
        {w > 0 && <span>Дерево: {w}</span>}
        {o > 0 && <span>Камень: {o}</span>}
      </p>
    );
  }, [constructionCost.gold, constructionCost.wood, constructionCost.ore]);

  return (
    <>
      <div className={styles.tabs}>
        <Button onClick={() => setActiveTab(TypeBuilding.Extraction)}>
          {TypeBuilding.Extraction}
        </Button>
        <Button onClick={() => setActiveTab(TypeBuilding.Municipal)}>
          {TypeBuilding.Municipal}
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

        <div className={styles.btns}>
          <Button type="small" onClick={construct} disabled={isBuildDisabled}>
            Строить
          </Button>
          <Button type="small" onClick={closeModal}>
            Отмена
          </Button>
        </div>
      </div>
    </>
  );
};

export default Construction;
