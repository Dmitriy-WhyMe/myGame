import { useEffect, useMemo, useState } from 'react';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import useScienceStore from '@/store/useScienceStore';
import { useMissions } from '@/store/useMissionsStore';
import { TypeBuilding } from '@/types/GlobalTypes';
import { wsService } from '@/services/wsService';
import { Button } from '@/components/ui/button/Button';
import { getMaxPlayerMissions } from '@/helpers/getMaxPlayerMissions';
import styles from './MissionFormation.module.sass';

type MissionFormationProps = {
  cellKey: string;
};

type SpeedMode = 'slow' | 'normal' | 'fast' | 'veryFast';

const SUB_COLS = 9;
const SUB_ROWS = 7;
const SECONDS_PER_CELL_AT_FULL_SPEED = 60;
const FIELD_RESEARCH_SCIENCE_ID = 'special-field-research';

const SPEED_OPTIONS: Array<{
  key: SpeedMode;
  label: string;
  speedMultiplier: number;
  deathChance: number;
}> = [
  { key: 'slow', label: 'Медленно', speedMultiplier: 0.25, deathChance: 2.5 },
  { key: 'normal', label: 'Нормально', speedMultiplier: 0.5, deathChance: 5 },
  { key: 'fast', label: 'Ускоренно', speedMultiplier: 0.75, deathChance: 7.5 },
  { key: 'veryFast', label: 'Быстро', speedMultiplier: 1, deathChance: 10 },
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
  const completedScienceLevels = useScienceStore(
    (state) => state.completedScienceLevels,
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
  const maxMissions = getMaxPlayerMissions(completedScienceLevels);
  const validationMessage = useMemo(() => {
    if (freeResearchers <= 0) return 'Недостаточно свободных исследователей';
    if (missions.length >= maxMissions) return 'Достигнут лимит миссий';
    return '';
  }, [freeResearchers, maxMissions, missions.length]);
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
    <div className={styles.exploration}>
      <div className={styles.layout}>
        <aside className={styles.agent}>
          <img
            src="/assets/units/Исследователь-1-Раса.png"
            alt="Исследователь"
            loading="lazy"
          />
          <strong>Исследователь</strong>
          <div className={styles.count}>
            <b>{freeResearchers > 0 ? 1 : 0} / {freeResearchers}</b>
            <span>доступно</span>
          </div>
        </aside>

        <div className={styles.details}>
          <div className={styles.destination}>
            <h2>Ничейная земля</h2>
            <div className={styles.coordinates}>Координаты: {cellKey}</div>
          </div>

          <div className={styles.speedHeading}>
            <strong>Скорость миссии</strong>
            <span className={styles.risk}>
              Шанс гибели <b>{effectiveDeathChance}%</b>
            </span>
          </div>

          <div
            className={styles.speeds}
            role="group"
            aria-label="Скорость миссии"
          >
            {SPEED_OPTIONS.map((option) => (
              <button
                type="button"
                key={option.key}
                aria-pressed={option.key === speedMode}
                onClick={() => setSpeedMode(option.key)}
                disabled={isSending}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className={styles.timeline}>
            <div className={styles.time}>
              <small>Прибытие</small>
              <strong>{times.arrivalClock}</strong>
              <small>через {formatDuration(times.getThereSec)}</small>
            </div>
            <div className={styles.time}>
              <small>Возвращение</small>
              <strong>{times.returnClock}</strong>
              <small>через {formatDuration(times.totalSec)}</small>
            </div>
          </div>

          {validationMessage && (
            <div className={styles.error} role="alert">
              {validationMessage}
            </div>
          )}
        </div>
      </div>

      <footer className={styles.actions}>
        <Button
          type="small"
          tone="success"
          onClick={startMission}
          disabled={isStartDisabled}
        >
          {isSending ? 'Отправка...' : 'Исследовать'}
        </Button>
        <Button type="small" onClick={closeModal} disabled={isSending}>
          Отмена
        </Button>
      </footer>
    </div>
  );
};

export default MissionFormation;
