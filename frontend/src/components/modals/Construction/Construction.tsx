import { useState } from 'react';
import useTabs from '@/hooks/useTabs';
import { useActivePossessionId } from '@/hooks/useActivePossessionId';
import { hasSufficientResources } from '@/helpers/hasSufficientResources';

import {
  useCenterCellsStore,
  useModalStore,
  useResourcesStore,
  useTownshipsCellStore,
} from '@/store/stores';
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
  const { buildingСonstruction: buildingСonstructionCenter } = useCenterCellsStore();
  const { buildingСonstruction: buildingСonstructionTownship } = useTownshipsCellStore();
  const { resourceObjects, decrement, updateProductionPerHour } = useResourcesStore();

  const { activeTab, setActiveTab } = useTabs(TypeBuilding.Extraction);
  const IdActivePossession = useActivePossessionId();
  const [activeBuilding, setActiveBuilding] = useState(BuildingsExtraction[0]);

  const construct = () => {
    if (!number) return;

    const constructionCost = activeBuilding.levels[0].сonstructionСost;
    const resources = resourceObjects[0].resources;

    if (type === 'center' && hasSufficientResources(resources, constructionCost)) {
      // Для строительства в центре
      decrement(
        IdActivePossession,
        ResourceType.Gold,
        activeBuilding.levels[0].сonstructionСost.gold,
      );
      decrement(
        IdActivePossession,
        ResourceType.Wood,
        activeBuilding.levels[0].сonstructionСost.wood,
      );
      decrement(
        IdActivePossession,
        ResourceType.Ore,
        activeBuilding.levels[0].сonstructionСost.ore,
      );
      buildingСonstructionCenter(
        number,
        activeBuilding.id,
        activeBuilding.type as TypeBuilding,
      );
      updateProductionPerHour();
      closeModal();
    } else if (
      type === 'township' &&
      hasSufficientResources(resources, constructionCost)
    ) {
      // Для строительства в посёлках
      decrement(
        IdActivePossession,
        ResourceType.Gold,
        activeBuilding.levels[0].сonstructionСost.gold,
      );
      decrement(
        IdActivePossession,
        ResourceType.Wood,
        activeBuilding.levels[0].сonstructionСost.wood,
      );
      decrement(
        IdActivePossession,
        ResourceType.Ore,
        activeBuilding.levels[0].сonstructionСost.ore,
      );
      updateProductionPerHour();
      buildingСonstructionTownship(
        number,
        activeBuilding.id,
        activeBuilding.type as TypeBuilding,
      );
      closeModal();
    }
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
        <h4>{activeBuilding.title}</h4>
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
