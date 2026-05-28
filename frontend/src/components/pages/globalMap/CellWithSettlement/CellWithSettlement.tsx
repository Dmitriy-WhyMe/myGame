import { SubCell } from '@/store/useMapStore';
import styles from './CellWithSettlement.module.sass';
import { useAuthStore } from '@/store/stores';

type CellWithSettlementProps = {
  sc: SubCell;
};

const CellWithSettlement = ({ sc }: CellWithSettlementProps) => {
  const profile = useAuthStore((s) => s.profile);

  return (
    <div>
      {sc.settlements.slice(0, 4).map((s) => (
        <div
          key={`${s.profileId}-${s.possessionId}`}
          title={`Владелец: ${s.login} • profileId=${s.profileId} • possessionId=${s.possessionId}`}
          className={styles.mainBuilding}
        >
          <img
            src={`/assets/buildings/Main/Главное здание - ${s.mainBuildingLvl} Уровень 1 Раса.webp`}
            alt=""
            loading="lazy"
          />
          <div
            className={styles.mainBuilding__Text}
            style={{
              color: s.profileId === profile?.id ? 'yellow' : 'white',
            }}
          >
            <p>
              {s.title}[{s.mainBuildingLvl}]
            </p>
            <p>{s.login}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

export default CellWithSettlement;
