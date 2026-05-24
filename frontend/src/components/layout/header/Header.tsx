import { useResources, useResourcesSync } from '@/store/useResourcesStore';
import { usePeople, usePeopleSync } from '@/store/usePeopleStore';

import styles from './Header.module.sass';

import GoldIcon from '@/assets/decor/gold.png';
import WoddIcon from '@/assets/decor/wood.png';
import OreIcon from '@/assets/decor/ore.png';
import StorageIcon from '@/assets/decor/storage.png';

import Decor1 from '@/assets/header/decor-1.png';
import Decor2 from '@/assets/header/decor-2.png';
import Decor3 from '@/assets/header/decor-3.png';
import Decor4 from '@/assets/header/decor-5.png';
import Decor5 from '@/assets/header/decor-6.png';
import Decor6 from '@/assets/header/decor-7.png';
import Tooltip from '@/components/ui/Tooltip/Tooltip';

const Header = () => {
  useResourcesSync();
  usePeopleSync();

  const {
    gold,
    wood,
    ore,
    goldPerHour,
    woodPerHour,
    orePerHour,
    goldMax,
    woodMax,
    oreMax,
    warehouseCapacity,
  } = useResources();

  const { total, free, workers, perHour, max } = usePeople();

  const getValueClassName = (value: number, maxValue: number) =>
    [styles.value, value === maxValue && styles.danger, value > maxValue && styles.error]
      .filter(Boolean)
      .join(' ');

  return (
    <header className={styles.header}>
      <img src={Decor5} className={styles.decor11} alt="" />
      <div className={styles.overflow}>
        <img src={Decor1} className={styles.decor1} alt="" />
        <div className={styles.panel}>
          <img src={Decor2} className={styles.decor2} alt="" />
          <img src={Decor2} className={styles.decor3} alt="" />
          <img src={Decor2} className={styles.decor4} alt="" />
          <img src={Decor2} className={styles.decor5} alt="" />

          <img src={Decor3} className={styles.decor6} alt="" />
          <img src={Decor3} className={styles.decor7} alt="" />
          <img src={Decor3} className={styles.decor8} alt="" />
          <img src={Decor3} className={styles.decor9} alt="" />

          <div className={styles.leftCol}>
            <div className={styles.emblem}>
              <div className={styles.emblemInner}>♛</div>
            </div>

            <div className={styles.resources}>
              <Tooltip
                content={
                  <>
                    <p>
                      <b>Золото</b>
                    </p>
                    {goldPerHour > 0 && <p>Добывается: +{goldPerHour}/ч</p>}
                    <p>Вместимость склада: {Math.round(warehouseCapacity / 3)}</p>
                  </>
                }
              >
                <div className={styles.item}>
                  <img src={Decor4} className={styles.decor10} alt="" />
                  <img src={GoldIcon} className={styles.icon} alt="" />
                  <div className={styles.text}>
                    <span className={getValueClassName(gold, goldMax)}>{gold}</span>
                  </div>
                </div>
              </Tooltip>
              <Tooltip
                content={
                  <>
                    <p>
                      <b>Дерево</b>
                    </p>
                    {woodPerHour > 0 && <p>Добывается: +{woodPerHour}/ч</p>}
                    <p>Вместимость склада: {Math.round(warehouseCapacity / 3)}</p>
                  </>
                }
              >
                <div className={styles.item}>
                  <img src={Decor4} className={styles.decor10} alt="" />
                  <img src={WoddIcon} className={styles.icon} alt="" />
                  <div className={styles.text}>
                    <span className={getValueClassName(wood, woodMax)}>{wood}</span>
                  </div>
                </div>
              </Tooltip>
              <Tooltip
                content={
                  <>
                    <p>
                      <b>Камень</b>
                    </p>
                    {orePerHour > 0 && <p>Добывается: +{orePerHour}/ч</p>}
                    <p>Вместимость склада: {Math.round(warehouseCapacity / 3)}</p>
                  </>
                }
              >
                <div className={styles.item}>
                  <img src={Decor4} className={styles.decor10} alt="" />
                  <img src={OreIcon} className={styles.icon} alt="" />
                  <div className={styles.text}>
                    <span className={getValueClassName(ore, oreMax)}>{ore}</span>
                  </div>
                </div>
              </Tooltip>
            </div>
          </div>

          <Tooltip
            content={
              <>
                <p>
                  <b>Население</b>
                </p>
                {perHour > 0 && <p>Прирост: +{perHour}/ч</p>}
              </>
            }
          >
            <div className={styles.people}>
              <img src={Decor6} className={styles.decor12} alt="" />
              <div className={styles.population}>
                <span className={styles.label}>Население</span>
                <span className={styles.peopleValue}>
                  {total} / {max}
                </span>
              </div>

              <div className={styles.workers}>
                <div className={styles.peopleLine}>
                  <span className={styles.label}>Свободно</span>
                  <span className={styles.peopleValue}>{free}</span>
                </div>

                <div className={styles.peopleLine}>
                  <span className={styles.label}>Рабочие</span>
                  <span className={styles.peopleValue}>{workers}</span>
                </div>
              </div>
            </div>
          </Tooltip>
        </div>
      </div>
    </header>
  );
};

export default Header;
