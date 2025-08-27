import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import {
  useCenterCellsStore,
  useModalStore,
  useTownshipsCellStore,
  useResourcesStore,
} from '@/store/stores';
import { useActivePossessionId } from '@/hooks/useActivePossessionId';
import { findBuildingById } from '@/helpers/findBuildingById';

import { Button } from '@/components/ui/button/Button';

import styles from './Improvements.module.sass';
import { hasSufficientResources } from '@/helpers/hasSufficientResources';
import { ResourceType } from '@/types/ResourceTypes';

interface ImprovementsProps {
  CircularMenuContent: ICircularMenuContent;
}

const Improvements = ({ CircularMenuContent }: ImprovementsProps) => {
  const { closeModal } = useModalStore();
  const { buildingImprovements: buildingImprovementsCenter } = useCenterCellsStore();
  const { buildingImprovements: buildingImprovementsTownship } = useTownshipsCellStore();
  const { resourceObjects, decrement } = useResourcesStore();
  const IdActivePossession = useActivePossessionId();
  // Поиск здания по idBuilding
  const building = findBuildingById(CircularMenuContent.idBuilding);

  const constructionCost =
    building && building.levels[CircularMenuContent.lvlBuilding].сonstructionСost;
  const resources = resourceObjects[0].resources;

  const improvements = () => {
    if (constructionCost && !hasSufficientResources(resources, constructionCost)) return;

    if (building) {
      const { gold, wood, ore } =
        building.levels[CircularMenuContent.lvlBuilding].сonstructionСost;

      decrement(IdActivePossession, ResourceType.Gold, gold);
      decrement(IdActivePossession, ResourceType.Wood, wood);
      decrement(IdActivePossession, ResourceType.Ore, ore);
    }

    if (CircularMenuContent.typeCell === 'center' && CircularMenuContent.numberCell) {
      buildingImprovementsCenter(
        CircularMenuContent.numberCell,
        CircularMenuContent.lvlBuilding + 1,
        IdActivePossession,
      );
    } else if (
      CircularMenuContent.typeCell === 'township' &&
      CircularMenuContent.numberCell
    ) {
      buildingImprovementsTownship(
        CircularMenuContent.numberCell,
        CircularMenuContent.lvlBuilding + 1,
        IdActivePossession,
      );
    }
    closeModal();
  };

  return (
    <div className={styles.modal}>
      <h4>{CircularMenuContent.titleBuilding}</h4>
      <div className={styles.items}>
        <div className={styles.item}>
          <p>Уровень {CircularMenuContent.lvlBuilding}</p>
          <span>
            {building?.resource + ' '}
            {building?.levels[CircularMenuContent.lvlBuilding - 1].extractionSpeed}
          </span>
        </div>
        <div className={styles.item}>
          <p>Уровень {CircularMenuContent.lvlBuilding + 1}</p>
          <span>
            {building?.resource + ' '}
            {building?.levels[CircularMenuContent.lvlBuilding].extractionSpeed}
          </span>
        </div>
      </div>

      {building && (
        <p className={styles.info}>
          Необходимо:
          {building.levels[CircularMenuContent.lvlBuilding].сonstructionСost?.gold >
            0 && (
            <span>
              Золото:{' '}
              {building.levels[CircularMenuContent.lvlBuilding].сonstructionСost.gold}
            </span>
          )}
          {building.levels[CircularMenuContent.lvlBuilding].сonstructionСost?.wood >
            0 && (
            <span>
              Дерево:{' '}
              {building.levels[CircularMenuContent.lvlBuilding].сonstructionСost.wood}
            </span>
          )}
          {building.levels[CircularMenuContent.lvlBuilding].сonstructionСost?.ore > 0 && (
            <span>
              Камень:{' '}
              {building.levels[CircularMenuContent.lvlBuilding].сonstructionСost.ore}
            </span>
          )}
        </p>
      )}

      {constructionCost && !hasSufficientResources(resources, constructionCost) && (
        <p className={styles.warning}>Недостаточно ресурсов для улучшения</p>
      )}

      <div className={styles.btns}>
        <Button type="small" onClick={improvements}>
          Улучшить
        </Button>
        <Button type="small" onClick={closeModal}>
          Отмена
        </Button>
      </div>
    </div>
  );
};

export default Improvements;
