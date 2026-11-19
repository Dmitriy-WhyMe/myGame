import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button/Button';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import useScienceStore from '@/store/useScienceStore';
import { useMissions } from '@/store/useMissionsStore';
import { TypeBuilding } from '@/types/GlobalTypes';
import { wsService } from '@/services/wsService';
import styles from './MissionFormation.module.sass';

type MissionFormationProps = {
  cellKey: string;
};

type SpeedMode = 'slow' | 'normal' | 'fast' | 'veryFast';

const SUB_COLS = 9;
const SUB_ROWS = 7;
const SECONDS_PER_CELL_AT_FULL_SPEED = 60;
const MAX_PLAYER_MISSIONS = 10;
const FIELD_RESEARCH_SCIENCE_ID = 'special-field-research';

const SPEED_OPTIONS: Array<{
  key: SpeedMode;
  label: string;
  speedMultiplier: number;
  deathChance: number;
  markerLeft: string;
}> = [
  { key: 'slow', label: 'Медленно', speedMultiplier: 0.25, deathChance: 2.5, markerLeft: '0%' },
  { key: 'normal', label: 'Нормально', speedMultiplier: 0.5, deathChance: 5, markerLeft: '33%' },
  { key: 'fast', label: 'Ускоренно', speedMultiplier: 0.75, deathChance: 7.5, markerLeft: '66%' },
  { key: 'veryFast', label: 'Быстро', speedMultiplier: 1, deathChance: 10, markerLeft: '100%' },
];

const pad = (value: number) => String(value).padStart(2, '0');

const formatClock = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const formatDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const restSeconds = safeSeconds % 60;

  return `${hours}:${pad(minutes)}:${pad(restSeconds)}`;
};

const parseCellKey = (cellKey: string) => {
  const [bigX, bigY, innerIndex] = cellKey.split('-').map(Number);
  if (!Number.isFinite(bigX) || !Number.isFinite(bigY) || !Number.isFinite(innerIndex)) {
    return null;
  }

  return {
    bigX,
    bigY,
    col: (innerIndex - 1) % SUB_COLS,
    row: Math.floor((innerIndex - 1) / SUB_COLS),
  };
};

const getCellDistance = (fromCellKey: string, toCellKey: string) => {
  const from = parseCellKey(fromCellKey);
  const to = parseCellKey(toCellKey);
  if (!from || !to) return 1;

  const fromX = (from.bigX - 1) * SUB_COLS + from.col;
  const fromY = (from.bigY - 1) * SUB_ROWS + from.row;
  const toX = (to.bigX - 1) * SUB_COLS + to.col;
  const toY = (to.bigY - 1) * SUB_ROWS + to.row;

  return Math.max(1, Math.abs(fromX - toX) + Math.abs(fromY - toY));
};

const MissionFormation = ({ cellKey }: MissionFormationProps) => {
  const profile = useAuthStore((state) => state.profile);
  const buildings = useBuildingsStore((state) => state.buildings);
  const closeModal = useModalStore((state) => state.closeModal);
  const fieldResearchLevel = useScienceStore(
    (state) => state.completedScienceLevels[FIELD_RESEARCH_SCIENCE_ID] ?? 0,
  );
  const { missions } = useMissions();
  const [now, setNow] = useState(Date.now());
  const [isSending, setIsSending] = useState(false);
  const [speedMode, setSpeedMode] = useState<SpeedMode>('fast');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const activePossession = profile?.possessions.find((possession) => possession.active)
    ?? profile?.possessions[0];

  const aliveResearchers = buildings
    .filter((building) => building.type === TypeBuilding.Special)
    .reduce((total, building) => total + (building.researchers?.aliveResearchers ?? 0), 0);

  const busyResearchers = missions.filter(
    (mission) => mission.target === 'CellResearch',
  ).length;
  const freeResearchers = Math.max(0, aliveResearchers - busyResearchers);
  const validationMessage = useMemo(() => {
    if (freeResearchers <= 0) return 'Недостаточно свободных исследователей';
    if (missions.length >= MAX_PLAYER_MISSIONS) return 'Достигнут лимит миссий';
    return '';
  }, [freeResearchers, missions.length]);
  const isStartDisabled = isSending || Boolean(validationMessage);

  const selectedSpeed = SPEED_OPTIONS.find((option) => option.key === speedMode)
    ?? SPEED_OPTIONS[2];
  const deathChanceReduction = fieldResearchLevel >= 2 ? 2 : fieldResearchLevel >= 1 ? 1 : 0;
  const effectiveDeathChance = Math.max(
    0,
    selectedSpeed.deathChance - deathChanceReduction,
  );

  const times = useMemo(() => {
    const distance = getCellDistance(activePossession?.cellKey ?? cellKey, cellKey);
    const baseSeconds = distance * SECONDS_PER_CELL_AT_FULL_SPEED;
    const getThereSec = Math.round(baseSeconds / selectedSpeed.speedMultiplier);
    const returnSec = getThereSec;
    const arrivalAt = now + getThereSec * 1000;
    const returnAt = now + (getThereSec + returnSec) * 1000;

    return {
      getThereSec,
      totalSec: getThereSec + returnSec,
      arrivalClock: formatClock(arrivalAt),
      returnClock: formatClock(returnAt),
    };
  }, [activePossession?.cellKey, cellKey, now, selectedSpeed.speedMultiplier]);

  const startMission = () => {
    if (validationMessage) return;

    setIsSending(true);
    const sent = wsService.send('start-cell-research', { cellKey, speedMode });

    if (sent) {
      closeModal();
      return;
    }

    setIsSending(false);
  };

  return (
    <div className={styles.MissionFormation}>
      <h2>Формирование и отправка миссии</h2>

      <div className={styles.MissionFormation__grid}>
        <p>Куда</p>
        <div className={styles.MissionFormation__target}>
          <span>[{cellKey}]</span>
          <strong>Ничейная земля</strong>
        </div>

        <p>Цель</p>
        <div>Исследование местности</div>

        <p>Скорость</p>
        <div className={styles.MissionFormation__speed}>
          <div className={styles.MissionFormation__speedLabels}>
            {SPEED_OPTIONS.map((option) => (
              <Button
                type="default"
                className={option.key === speedMode ? styles.activeSpeed : ''}
                key={option.key}
                onClick={() => setSpeedMode(option.key)}
              >
                {option.label}
              </Button>
            ))}
          </div>
          <div className={styles.MissionFormation__speedTrack}>
            <span style={{ left: selectedSpeed.markerLeft }} />
          </div>
        </div>

        <p>Шанс гибели</p>
        <div>{effectiveDeathChance}%</div>

        <p>Время прибытия\возврата</p>
        <div className={styles.MissionFormation__timeRow}>
          <strong>{times.arrivalClock}</strong>
          <span>через {formatDuration(times.getThereSec)}</span>
          <span>\</span>
          <strong>{times.returnClock}</strong>
          <span>через {formatDuration(times.totalSec)}</span>
        </div>

        <p>Миссию выполняет</p>
        <div className={styles.MissionFormation__performer}>
          <div className={styles.MissionFormation__portrait}>
            <span />
            <strong>1/{freeResearchers}</strong>
          </div>
        </div>
      </div>

      <div className={styles.MissionFormation__actions}>
        {validationMessage && (
          <div className={styles.MissionFormation__error}>{validationMessage}</div>
        )}
        <Button
          type="small"
          onClick={startMission}
          disabled={isStartDisabled}
        >
          {isSending ? '...' : 'Начать миссию'}
        </Button>
      </div>
    </div>
  );
};

export default MissionFormation;
