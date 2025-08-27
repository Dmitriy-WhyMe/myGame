import { useState } from 'react';
import useTabs from '@/hooks/useTabs';
import { useActivePossessionId } from '@/hooks/useActivePossessionId';
import { hasSufficientResources } from '@/helpers/hasSufficientResources';

import {
  useModalStore,
  useQueueConstructionImprovementsStore,
  useResourcesStore,
} from '@/store/stores';
import { Button } from '@/components/ui/button/Button';

import { BuildingsExtraction } from '@/constants/Buildings/BuildingsExtraction';

import { StatusBuilding, TypeBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';

import styles from './Construction.module.sass';

interface IConstructionProps {
  number: number | undefined;
  type: 'township' | 'empty' | 'center' | 'blocked';
}

const Construction = ({ number, type }: IConstructionProps) => {
  const { closeModal } = useModalStore();
  const { addToQueue } = useQueueConstructionImprovementsStore();
  const { resourceObjects, decrement } = useResourcesStore();

  const { activeTab, setActiveTab } = useTabs(TypeBuilding.Extraction);
  const IdActivePossession = useActivePossessionId();
  const [activeBuilding, setActiveBuilding] = useState(BuildingsExtraction[0]);

  const constructionCost = activeBuilding.levels[0].сonstructionСost;
  const resources = resourceObjects[0].resources;

  const construct = () => {
    if (!number || !hasSufficientResources(resources, constructionCost)) return;

    const { gold, wood, ore } = activeBuilding.levels[0].сonstructionСost;

    decrement(IdActivePossession, ResourceType.Gold, gold);
    decrement(IdActivePossession, ResourceType.Wood, wood);
    decrement(IdActivePossession, ResourceType.Ore, ore);

    if (type === 'center' || type === 'township') {
      addToQueue({
        idBuilding: activeBuilding.id,
        cellNumber: number,
        buildingLocation: type,
        typeBuilding: activeBuilding.type as TypeBuilding,
        upgradeTime: activeBuilding.levels[0].upgradeTime * 20,
        status: StatusBuilding.Сonstruction,
      });
    }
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
          {!hasSufficientResources(resources, constructionCost) && (
            <p>Недостаточно ресурсов для строительства</p>
          )}
        </div>

        <p>
          Необходимо:
          {activeBuilding.levels[0].сonstructionСost?.gold > 0 && (
            <span>Золото: {activeBuilding.levels[0].сonstructionСost.gold}</span>
          )}
          {activeBuilding.levels[0].сonstructionСost?.wood > 0 && (
            <span>Дерево: {activeBuilding.levels[0].сonstructionСost.wood}</span>
          )}
          {activeBuilding.levels[0].сonstructionСost?.ore > 0 && (
            <span>Камень: {activeBuilding.levels[0].сonstructionСost.ore}</span>
          )}
        </p>
        <div className={styles.btns}>
          <Button type="small" onClick={construct}>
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
