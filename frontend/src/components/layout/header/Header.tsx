import { useResources, useResourcesSync } from '@/store/useResourcesStore';
import { usePeople, usePeopleSync } from '@/store/usePeopleStore';

import GoldIcon from '@/assets/uiComponent/icons/gold.png';
import PopulationIcon from '@/assets/uiComponent/icons/population.png';
import StoneIcon from '@/assets/uiComponent/icons/stone.png';
import WoodIcon from '@/assets/uiComponent/icons/wood.png';
import Tooltip from '@/components/ui/Tooltip/Tooltip';

import styles from './Header.module.sass';

const Header = () => {
  useResourcesSync();
  usePeopleSync();

  const {
    gold, wood, ore, goldPerHour, woodPerHour, orePerHour,
    goldMax, woodMax, oreMax, warehouseCapacity,
  } = useResources();
  const { total, free, workers, perHour, max } = usePeople();

  const getValueClassName = (value: number, maxValue: number) =>
    [styles.resourceValue, value === maxValue && styles.danger, value > maxValue && styles.error]
      .filter(Boolean).join(' ');

  const resourcePanel = (label: string, icon: string, value: number, maxValue: number) => (
    <div className={styles.panel}>
      <img className={styles.resourceIcon} src={icon} alt="" />
      <div className={styles.resourceData}>
        <span className={styles.resourceLabel}>{label}</span>
        <strong className={getValueClassName(value, maxValue)}>{value}</strong>
      </div>
    </div>
  );

  return (
    <header className={styles.header}>
      <div className={styles.hud}>
        <Tooltip className={styles.tooltipTrigger} content={<><p><b>Золото</b></p>{goldPerHour > 0 && <p>Добывается: +{goldPerHour}/ч</p>}<p>Вместимость склада: {Math.round(warehouseCapacity / 3)}</p></>}>
          {resourcePanel('Золото', GoldIcon, gold, goldMax)}
        </Tooltip>
        <Tooltip className={styles.tooltipTrigger} content={<><p><b>Дерево</b></p>{woodPerHour > 0 && <p>Добывается: +{woodPerHour}/ч</p>}<p>Вместимость склада: {Math.round(warehouseCapacity / 3)}</p></>}>
          {resourcePanel('Дерево', WoodIcon, wood, woodMax)}
        </Tooltip>
        <Tooltip className={styles.tooltipTrigger} content={<><p><b>Камень</b></p>{orePerHour > 0 && <p>Добывается: +{orePerHour}/ч</p>}<p>Вместимость склада: {Math.round(warehouseCapacity / 3)}</p></>}>
          {resourcePanel('Камень', StoneIcon, ore, oreMax)}
        </Tooltip>
        <div className={`${styles.panel} ${styles.centerPanel}`} />
        <Tooltip className={styles.tooltipTrigger} content={<><p><b>Население</b></p>{perHour > 0 && <p>Прирост: +{perHour}/ч</p>}</>}>
          <div className={`${styles.panel} ${styles.populationPanel}`}>
            <img className={styles.populationIcon} src={PopulationIcon} alt="" />
            <div className={styles.populationData}>
              <div className={styles.populationTotal}>Население {total} / {max}</div>
              <div className={styles.populationDetail}>Свободно {free}, Рабочие {workers}</div>
            </div>
          </div>
        </Tooltip>
      </div>
    </header>
  );
};

export default Header;
