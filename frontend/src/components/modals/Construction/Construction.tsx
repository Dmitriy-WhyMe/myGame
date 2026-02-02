import { useEffect, useMemo, useState } from 'react';

import useTabs from '@/hooks/useTabs';
import {
  useModalStore,
  useQueueConstructionImprovementsStore,
  useResourcesStore,
  useBuildingsStore,
} from '@/store/stores';
import { Button } from '@/components/ui/button/Button';
import { TypeBuilding } from '@/types/GlobalTypes';
import styles from './Construction.module.sass';
import { ConstructionCost } from '@/store/useBuildingsStore';
import { ResourceType } from '@/types/ResourceTypes';

interface IConstructionProps {
  number: number | undefined;
  type: 'township' | 'empty' | 'center' | 'blocked';
}

const EMPTY_COST: ConstructionCost = {};

const Construction = ({ number, type }: IConstructionProps) => {
  const { closeModal } = useModalStore();
  const { syncWithBackend } = useQueueConstructionImprovementsStore();

  const { gold, wood, ore, constructBuilding } = useResourcesStore();
  const { getCatalogByType, getConstructionCost } = useBuildingsStore();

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
      prev && buildingsByTab.some((b) => b.id === prev) ? prev : buildingsByTab[0].id,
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

  const canBuild = useMemo(() => {
    if (number == null || !activeBuilding) return false;

    const {
      [ResourceType.Gold]: needGold = 0,
      [ResourceType.Wood]: needWood = 0,
      [ResourceType.Ore]: needOre = 0,
    } = constructionCost;

    return gold >= needGold && wood >= needWood && ore >= needOre;
  }, [number, activeBuilding, constructionCost, gold, wood, ore]);

  const construct = async () => {
    if (!canBuild || !canBuildInCell || number == null || !activeBuilding) return;

    const location = type === 'center' ? 'Main' : 'Township';

    const res = await constructBuilding(activeBuilding.id, location, number);

    if (!res.success) return;

    syncWithBackend(res.buildings);
    closeModal();
  };

  console.log(buildingsByTab);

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
        {activeTab === TypeBuilding.Extraction &&
          buildingsByTab.map((building) => (
            <Button key={building.id} onClick={() => setActiveBuildingId(building.id)}>
              {building.title}
            </Button>
          ))}

        {activeTab === TypeBuilding.Municipal &&
          buildingsByTab.map((building) => (
            <Button key={building.id} onClick={() => setActiveBuildingId(building.id)}>
              {building.title}
            </Button>
          ))}
      </div>

      <div className={styles.info}>
        <div className={styles.row}>
          <h4>{activeBuilding?.title ?? '—'}</h4>
          {!canBuild && <p>Недостаточно ресурсов для строительства</p>}
        </div>

        <p>
          Необходимо:
          {constructionCost.gold ? <span>Золото: {constructionCost.gold}</span> : <></>}
          {constructionCost.wood ? <span>Дерево: {constructionCost.wood}</span> : <></>}
          {constructionCost.ore ? <span>Камень: {constructionCost.ore}</span> : <></>}
        </p>

        <div className={styles.btns}>
          <Button
            type="small"
            onClick={construct}
            disabled={!canBuild || !canBuildInCell}
          >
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
