import {
  useAllPossessionsStore,
  useCircularMenuStore,
  useModalStore,
  useQueueConstructionImprovementsStore,
  useSettingsStore,
} from '@/store/stores';
import { findBuildingById } from '@/helpers/findBuildingById';
import Construction from '@/components/modals/Construction/Construction';
import { StatusBuilding, TypeResourceCell } from '@/types/GlobalTypes';

import styles from './RhombusCell.module.sass';
import { useEffect, useState } from 'react';

interface IRhombus {
  number?: number;
  type: 'empty' | 'center' | 'blocked' | 'township';
  idBuilding?: number;
  lvlBuilding?: number;
  resourceType?: TypeResourceCell | null;
  status: StatusBuilding | null;
}

const RhombusCell = ({
  number,
  type,
  lvlBuilding,
  idBuilding,
  resourceType,
  status,
}: IRhombus) => {
  const { species } = useSettingsStore();
  const { openModal } = useModalStore();
  const { openCircularMenu } = useCircularMenuStore();
  const { getActivePossession } = useAllPossessionsStore();
  const { queue, getRemainingTime } = useQueueConstructionImprovementsStore();

  const [remainingTime, setRemainingTime] = useState({
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  // Получаем активное владение
  const activePossession = getActivePossession();
  const mainBuildingLevel = activePossession ? activePossession.lvlMainBuilding : 1;

  useEffect(() => {
    if (activePossession) {
      const interval = setInterval(() => {
        if (queue.length > 0) {
          const items = queue[activePossession.id - 1]?.items;
          if (items && items.length > 0) {
            //добавить доп условие на посёлки т.к. номер ячейки будет совпадать
            const foundItem = items.find((item) => item.cellNumber === number);

            if (foundItem) {
              const time = getRemainingTime(foundItem.finishTime);
              setRemainingTime(time);
            }
          }
        }
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [queue, getRemainingTime]);

  // Поиск здания по idBuilding
  const building = findBuildingById(idBuilding);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (idBuilding && building && lvlBuilding && number) {
      const rect = event.currentTarget.getBoundingClientRect();
      const position = {
        top: `${rect.top + window.scrollY - 36}px`,
        left: `${rect.left + window.scrollX - 36}px`,
      };

      openCircularMenu(
        building.id,
        lvlBuilding,
        building.maxLevel,
        'building',
        position,
        number,
        building.title,
        type === 'township' ? 'township' : 'center',
      );
    } else if (type === 'township' && mainBuildingLevel !== 5) {
      openModal(
        <p>Запрещено строить в посёлках пока ЦЗ не улучшено до 5 уровня</p>,
        'info',
      );
    } else {
      openModal(<Construction number={number} type={type} />, 'default');
    }
  };

  return (
    <>
      <button
        className={type === 'empty' ? styles.empty : styles.cell}
        onClick={handleClick}
      >
        {/* Для номера ячейки */}
        {(type === 'center' || type === 'township') && species === 'grid' && (
          <p className={styles.numberCell}>Номер ячейки: {number}</p>
        )}

        {/* Для Уровня здания */}
        {(type === 'center' || type === 'township') &&
        species === 'buildingLevels' &&
        lvlBuilding &&
        status === null &&
        lvlBuilding > 0 ? (
          <p className={styles.lvlBuilding}>Уровень здания: {lvlBuilding}</p>
        ) : (
          <></>
        )}

        {/* Для Отображения самого здания */}
        {idBuilding && building && species === 'cells' && status === null ? (
          <div className={styles.building}>
            <h4>{building.title}</h4>
          </div>
        ) : (
          <></>
        )}

        {/* Для Отображения времени строительства/улучшения */}
        {idBuilding && building && species !== 'grid' && status !== null ? (
          status === StatusBuilding.Сonstruction ? (
            queue.length > 0 &&
            queue[0].items.length > 0 && (
              <p>
                Time remaining: {remainingTime.hours}h {remainingTime.minutes}m{' '}
                {remainingTime.seconds}s
              </p>
            )
          ) : (
            <p>Идёт улучшение осталось:</p>
          )
        ) : (
          <></>
        )}

        {/* Для отображения ресурса в ячейке */}
        {resourceType === TypeResourceCell.Ore ? (
          <div className={styles.resource}></div>
        ) : (
          <></>
        )}
      </button>
    </>
  );
};

export default RhombusCell;
