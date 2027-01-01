import React, { useCallback, useMemo } from 'react';

import useSettingsStore from '@/store/useSettingsStore';
import useCircularMenuStore from '@/store/useCircularMenuStore';
import { useBuildings } from '@/store/useBuildingsStore';
import useSpyViewStore from '@/store/useSpyViewStore';

import BuildingTooltip from '@/components/shared/BuildingTooltip/BuildingTooltip';
import classNames from 'classnames';

import { BuildingLocation } from '@/types/GlobalTypes';

import styles from './CentralBuilding.module.sass';
import { useConstructionQueueStatus } from '@/hooks/useConstructionQueueStatus';
import { Skull } from 'lucide-react';

const CENTRAL_BUILDING_TEMPLATE_ID = 0;
const CENTRAL_BUILDING_MAX_LEVEL = 5;

function getMenuPosition(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return {
    top: `${rect.top + window.scrollY - 36}px`,
    left: `${rect.left + window.scrollX - 36}px`,
  };
}

const LEVEL_CLASS: Record<number, string> = {
  1: styles.mainBuildingLevelOne,
  2: styles.mainBuildingLevelTwo,
  3: styles.mainBuildingLevelThree,
  4: styles.mainBuildingLevelFour,
  5: styles.mainBuildingLevelFive,
};

const CentralBuilding = () => {
  const species = useSettingsStore((s) => s.species);
  const openCircularMenu = useCircularMenuStore((s) => s.openCircularMenu);
  const isSpyView = useSpyViewStore((s) => s.isViewing);
  const spySnapshot = useSpyViewStore((s) => s.snapshot);
  const isMonsterView = isSpyView && spySnapshot?.isMonster === true;
  const { mainBuildingLvl } = useBuildings();

  const {
    currentQueueItem,
    isConstructing,
    isQueued,
    remainingTime,
    showTimer,
    showQueue,
    shouldHideInfoLine,
  } = useConstructionQueueStatus({
    mode: 'byBuildingId',
    buildingId: CENTRAL_BUILDING_TEMPLATE_ID,
    enabled: !isSpyView,
    species,
  });

  const mainClass = classNames(styles.mainClass, LEVEL_CLASS[mainBuildingLvl], {
    [styles.monsterMainBuilding]: isMonsterView,
  });

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (isSpyView) return;

      const position = getMenuPosition(event.currentTarget);

      openCircularMenu(
        null,
        CENTRAL_BUILDING_TEMPLATE_ID,
        mainBuildingLvl,
        CENTRAL_BUILDING_MAX_LEVEL,
        'building',
        position,
        0,
        'Центральное здание',
        BuildingLocation.Main,
        isConstructing,
        isQueued,
      );
    },
    [openCircularMenu, mainBuildingLvl, isConstructing, isQueued, isSpyView],
  );

  const imageSrc = useMemo(() => {
    return `/assets/buildings/Main/Главное здание - ${mainBuildingLvl} Уровень 1 Раса.webp`;
  }, [mainBuildingLvl]);

  return (
    <BuildingTooltip id="main_building" title="Центральное здание" level={mainBuildingLvl} className={mainClass} onClick={handleClick}>
      {isMonsterView ? (
        <span className={styles.monsterIcon} aria-label="Владение монстров">
          <Skull aria-hidden="true" />
        </span>
      ) : (
        <img src={imageSrc} alt="" loading="lazy" />
      )}

      <div
        className={styles.info}
        style={{ visibility: shouldHideInfoLine ? 'hidden' : 'visible' }}
      >
        {isMonsterView ? (
          <p>Логово: {mainBuildingLvl}</p>
        ) : (
          <>
            {species === 'buildingLevels' && <p>Уровень здания: {mainBuildingLvl}</p>}
            {species === 'cells' && <p>ЦЗ</p>}
          </>
        )}
      </div>

      <p
        className={styles.timer}
        style={{ visibility: showTimer ? 'visible' : 'hidden' }}
      >
        {remainingTime.hours}h {remainingTime.minutes}m {remainingTime.seconds}s
      </p>

      <p
        className={styles.queue}
        style={{ visibility: showQueue ? 'visible' : 'hidden' }}
      >
        В очереди: #{currentQueueItem?.queuePosition ?? '?'}
      </p>
    </BuildingTooltip>
  );
};

export default CentralBuilding;
