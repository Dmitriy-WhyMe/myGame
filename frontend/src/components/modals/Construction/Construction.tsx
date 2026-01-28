import { useState } from 'react';
import useTabs from '@/hooks/useTabs';
import { hasSufficientResources } from '@/helpers/hasSufficientResources';

import { useModalStore } from '@/store/stores';
import useQueueConstructionImprovementsStore from '@/store/useQueueConstructionImprovementsStore';
import { useResources } from '@/store/useResourcesStore';
import { Button } from '@/components/ui/button/Button';

import { BuildingsExtraction } from '@/constants/Buildings/BuildingsExtraction';

import { TypeBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';

import styles from './Construction.module.sass';

interface IConstructionProps {
  number: number | undefined;
  type: 'township' | 'empty' | 'center' | 'blocked';
}

const Construction = ({ number, type }: IConstructionProps) => {
  const { closeModal } = useModalStore();
  const { syncWithBackend } = useQueueConstructionImprovementsStore();
  const { gold, wood, ore, constructBuilding } = useResources();

  const { activeTab, setActiveTab } = useTabs(TypeBuilding.Extraction);
  const [activeBuilding, setActiveBuilding] = useState(BuildingsExtraction[0]);

  const constructionCost = activeBuilding.levels[0].сonstructionСost;

  const resources = {
    [ResourceType.Gold]: { count: gold, productionPerHour: 0 },
    [ResourceType.Wood]: { count: wood, productionPerHour: 0 },
    [ResourceType.Ore]: { count: ore, productionPerHour: 0 },
  };

  const canBuild = !!number && hasSufficientResources(resources, constructionCost);
  const canBuildInCell = type === 'center' || type === 'township';

  const construct = async () => {
    if (!canBuild || !canBuildInCell || !number) return;

    const location = type === 'center' ? 'Main' : 'Township';

    const res = await constructBuilding(activeBuilding.id, location, number);

    if (!res.success) {
      return;
    }

    syncWithBackend(res.buildings);
    closeModal();
  };

  return (
    <>
      <div className={styles.tabs}>
        <Button onClick={() => setActiveTab(TypeBuilding.Extraction)}>
          {TypeBuilding.Extraction}
        </Button>
      </div>

      <div className={styles.tabContet}>
        {activeTab === TypeBuilding.Extraction &&
          BuildingsExtraction.map((building) => (
            <Button onClick={() => setActiveBuilding(building)} key={building.id}>
              {building.title}
            </Button>
          ))}
      </div>

      <div className={styles.info}>
        <div className={styles.row}>
          <h4>{activeBuilding.title}</h4>
          {!canBuild && <p>Недостаточно ресурсов для строительства</p>}
        </div>

        <p>
          Необходимо:
          {constructionCost?.gold > 0 && <span>Золото: {constructionCost.gold}</span>}
          {constructionCost?.wood > 0 && <span>Дерево: {constructionCost.wood}</span>}
          {constructionCost?.ore > 0 && <span>Камень: {constructionCost.ore}</span>}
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
