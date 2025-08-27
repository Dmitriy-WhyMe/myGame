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
    // Start production when component mounts
    startProduction(IdActivePossession, ResourceType.Gold);
    startProduction(IdActivePossession, ResourceType.Wood);
    startProduction(IdActivePossession, ResourceType.Ore);

    return () => {
      stopProduction(IdActivePossession);
    };
  }, []);

  // Safely get resources count
  const getResourceCount = (resourceType: ResourceType) => {
    if (!resourceObjects[IdActivePossession - 1]) return 0;
    return resourceObjects[IdActivePossession - 1].resources[resourceType]?.count || 0;
  };

  return (
    <div className={styles.header}>
      <div className={styles.row}>
        <div className={styles.resources}>
          <div className={styles.item}>
            Золото: <span>{getResourceCount(ResourceType.Gold).toFixed(0)}</span>
          </div>
          <div className={styles.item}>
            Дерево: <span>{getResourceCount(ResourceType.Wood).toFixed(0)}</span>
          </div>
          <div className={styles.item}>
            Руда: <span>{getResourceCount(ResourceType.Ore).toFixed(0)}</span>
          </div>
        </div>
        <p>Пользователь: {user?.familyName + ' ' + user?.givenName}</p>
      </div>
    </div>
  );
};

export default Header;
