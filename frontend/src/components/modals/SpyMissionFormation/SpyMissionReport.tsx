import { useModalStore } from '@/store/stores';
import { Button } from '@/components/ui/button/Button';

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
    <div
      style={{
        width: 'min(560px, calc(100vw - 32px))',
        minHeight: 430,
        padding: '34px 22px 22px',
        background: '#d8d1bd',
        color: '#050505',
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
        fontSize: 16,
        lineHeight: 1.45,
      }}
    >
      <p>
        Во владении <strong>{report?.targetTitle ?? 'Владение'}</strong> [
        {report?.targetCellKey ?? '-'}]{' '}
        {noResistance
          ? 'ваши шпионы не встретили сопротивления со стороны антишпионов противника'
          : 'ваши шпионы вступили в бой с антишпионами противника'}
      </p>

      <h3 style={{ textAlign: 'center', margin: 0 }}>Потери</h3>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 34,
          justifyItems: 'center',
          alignItems: 'start',
        }}
      >
        <UnitLossCard
          imageUrl="/assets/units/Шпион-1-Раса.png"
          before={spiesBefore}
          lost={spiesLost}
          after={spiesAfter}
        />
        <UnitLossCard
          imageUrl="/assets/buildings/Special/Шпионы-1-Раса.png"
          before={guardsBefore}
          lost={guardsLost}
          after={guardsAfter}
        />
      </div>

      <p>
        {spySuccess
          ? 'Ваши шпионы получили доступ во владение'
          : 'Ваши шпионы не смогли получить доступ во владение'}
      </p>

      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'center' }}>
        <Button type="small" onClick={closeModal}>
          OK
        </Button>
      </div>
    </div>
  );
};

type UnitLossCardProps = {
  imageUrl: string;
  before: number;
  lost: number;
  after: number;
};

const UnitLossCard = ({ imageUrl, before, lost, after }: UnitLossCardProps) => (
  <div style={{ position: 'relative', width: 104, height: 104 }}>
    <img
      src={imageUrl}
      alt=""
      loading="lazy"
      style={{ width: 104, height: 104, objectFit: 'cover' }}
    />
    <div
      style={{
        position: 'absolute',
        right: 4,
        bottom: 4,
        color: 'white',
        fontWeight: 700,
        textAlign: 'right',
        textShadow:
          '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000',
      }}
    >
      <div>{before}</div>
      <div>{lost}</div>
      <div>{after}</div>
    </div>
  </div>
);

export default SpyMissionReport;
