import { useKindeAuth } from '@kinde-oss/kinde-auth-react';
import { useEffect } from 'react';
import { useActivePossessionId } from '@/hooks/useActivePossessionId';
import { useResourcesStore } from '@/store/stores';

import { ResourceType } from '@/types/ResourceTypes';

import styles from './Header.module.sass';

const Header = () => {
  const { user } = useKindeAuth();
  const IdActivePossession = useActivePossessionId();

  const { resourceObjects, startProduction, stopProduction } = useResourcesStore();

  useEffect(() => {
    // начало производства при монтировании
    startProduction(IdActivePossession, ResourceType.Gold);
    startProduction(IdActivePossession, ResourceType.Wood);
    startProduction(IdActivePossession, ResourceType.Ore);
    return () => stopProduction(IdActivePossession); // остановка при размонтировании
  }, []);

  return (
    <div className={styles.header}>
      <div className={styles.row}>
        <div className={styles.resources}>
          <div className={styles.item}>
            Золото:{' '}
            <span>
              {resourceObjects[IdActivePossession - 1].resources.gold.count.toFixed(0)}
            </span>
          </div>
          <div className={styles.item}>
            Дерево:{' '}
            <span>
              {resourceObjects[IdActivePossession - 1].resources.wood.count.toFixed(0)}
            </span>
          </div>
          <div className={styles.item}>
            Руда:{' '}
            <span>
              {resourceObjects[IdActivePossession - 1].resources.ore.count.toFixed(0)}
            </span>
          </div>
        </div>
        <p>Пользователь: {user?.familyName + ' ' + user?.givenName}</p>
      </div>
    </div>
  );
};

export default Header;
