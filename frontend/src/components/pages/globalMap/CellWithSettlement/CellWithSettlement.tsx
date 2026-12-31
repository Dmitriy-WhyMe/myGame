import { SubCell } from '@/store/useMapStore';
import styles from './CellWithSettlement.module.sass';
import { useAuthStore } from '@/store/stores';
import { Skull } from 'lucide-react';

type CellWithSettlementProps = {
  sc: SubCell;
};

const CellWithSettlement = ({ sc }: CellWithSettlementProps) => {
  const profile = useAuthStore((s) => s.profile);

  return (
    <div className={styles.settlements}>
      {sc.settlements.slice(0, 4).map((s) => (
        <div
          key={`${s.profileId}-${s.possessionId}`}
          title={`Владелец: ${s.login} • profileId=${s.profileId} • possessionId=${s.possessionId}`}
          className={`${styles.mainBuilding} ${
            s.profileId === profile?.id ? styles.mainBuildingOwn : styles.mainBuildingEnemy
          }`}
        >
          <img
            src={`/assets/buildings/Main/Главное здание - ${s.mainBuildingLvl} Уровень 1 Раса.webp`}
            alt=""
            loading="lazy"
          />
          <div
            className={styles.mainBuilding__Text}
          >
            <p>
              {s.title}[{s.mainBuildingLvl}]
            </p>
            <p>{s.login}</p>
          </div>
        </div>
      ))}
      {sc.monsters.map((monster) => (
        <div
          key={`monster-${monster.id}`}
          title={`Владение монстров • уровень ${monster.level}`}
          className={styles.monsterRealm}
        >
          <Skull aria-hidden="true" />
          <div className={styles.mainBuilding__Text}>
            <p>Логово [{monster.level}]</p>
            <p>Монстры</p>
          </div>
        </div>
      ))}
    </div>
  );
};

export default CellWithSettlement;
