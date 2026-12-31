import {
  Binoculars,
  CheckCircle2,
  Heart,
  Shield,
  Skull,
  XCircle,
} from 'lucide-react';
import { useModalStore } from '@/store/stores';
import { Button } from '@/components/ui/button/Button';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import styles from './SpyMissionReport.module.sass';

export type SpyReport = {
  targetTitle?: string;
  targetCellKey?: string;
  spiesBefore?: number;
  spiesLost?: number;
  spiesAfter?: number;
  shadowGuardsBefore?: number;
  shadowGuardsLost?: number;
  shadowGuardsAfter?: number;
};

type SpyMissionReportProps = {
  report?: SpyReport;
  spySuccess: boolean;
};

type LossCardProps = {
  title: string;
  imageUrl?: string;
  imageAlt: string;
  troopType: string;
  before: number;
  lost: number;
  after: number;
};

const LossCard = ({
  title,
  imageUrl,
  imageAlt,
  troopType,
  before,
  lost,
  after,
}: LossCardProps) => (
  <section className={styles.lossCard}>
    <h3>{title}</h3>
    <div className={styles.lossCardBody}>
      <TroopCard type={troopType} title={imageAlt} imageUrl={imageUrl} variant="large"
        ariaLabel={imageAlt} />
      <dl className={styles.stats}>
        <div>
          <dt>
            <Shield size={18} aria-hidden="true" />
            Было
          </dt>
          <dd>{before}</dd>
        </div>
        <div className={styles.lost}>
          <dt>
            <Skull size={18} aria-hidden="true" />
            Потеряно
          </dt>
          <dd>{lost}</dd>
        </div>
        <div className={styles.remaining}>
          <dt>
            <Heart size={18} aria-hidden="true" />
            Осталось
          </dt>
          <dd>{after}</dd>
        </div>
      </dl>
    </div>
  </section>
);

const SpyMissionReport = ({ report, spySuccess }: SpyMissionReportProps) => {
  const closeModal = useModalStore((state) => state.closeModal);
  const spiesBefore = report?.spiesBefore ?? 0;
  const spiesLost = report?.spiesLost ?? 0;
  const spiesAfter = report?.spiesAfter ?? 0;
  const guardsBefore = report?.shadowGuardsBefore ?? 0;
  const guardsLost = report?.shadowGuardsLost ?? 0;
  const guardsAfter = report?.shadowGuardsAfter ?? 0;
  const noResistance = guardsBefore <= 0;

  return (
    <div className={styles.report}>
      <div className={styles.intro}>
        <div className={styles.introIcon}>
          <Binoculars size={29} aria-hidden="true" />
        </div>
        <p>
          Во владении <strong>{report?.targetTitle ?? 'Владение'}</strong>{' '}
          <span>[{report?.targetCellKey ?? '—'}]</span>{' '}
          {noResistance
            ? 'ваши шпионы не встретили сопротивления со стороны антишпионов противника.'
            : 'ваши шпионы вступили в бой с антишпионами противника.'}
        </p>
      </div>

      <div className={styles.sectionTitle}>
        <span />
        <h2>Потери</h2>
        <span />
      </div>

      <div className={styles.comparison}>
        <LossCard
          title="Ваши шпионы"
          troopType="spy"
          imageAlt="Шпион"
          before={spiesBefore}
          lost={spiesLost}
          after={spiesAfter}
        />
        <LossCard
          title="Противник"
          troopType="shadowGuard"
          imageUrl="/assets/buildings/Special/Шпионы-1-Раса.png"
          imageAlt="Антишпионы противника"
          before={guardsBefore}
          lost={guardsLost}
          after={guardsAfter}
        />
      </div>

      <div
        className={`${styles.result} ${spySuccess ? styles.success : styles.failure}`}
        role="status"
      >
        {spySuccess ? (
          <CheckCircle2 size={27} aria-hidden="true" />
        ) : (
          <XCircle size={27} aria-hidden="true" />
        )}
        <strong>
          {spySuccess
            ? 'Ваши шпионы получили доступ во владение.'
            : 'Ваши шпионы не смогли получить доступ во владение.'}
        </strong>
      </div>

      <div className={styles.actions}>
        <Button type="small" tone="success" onClick={closeModal} autoFocus>
          ОК
        </Button>
      </div>
    </div>
  );
};

export default SpyMissionReport;
