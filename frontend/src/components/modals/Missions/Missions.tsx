import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useMissions } from '@/store/useMissionsStore';
import type { MissionLocation, playerMission } from '@/store/useMissionsStore';
import styles from './Missions.module.sass';

const toSeconds = (value: string | number) => {
  const seconds = Number(value);
  return Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
};

const pad = (value: number) => String(value).padStart(2, '0');

const formatRemaining = (seconds: number) => {
  if (seconds <= 0) return '0';
  if (seconds < 60) return String(seconds);

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const restSeconds = seconds % 60;

  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(restSeconds)}`;
  return `${minutes}:${pad(restSeconds)}`;
};

const formatClockFromNow = (now: number, seconds: number) => {
  const date = new Date(now + Math.max(0, seconds) * 1000);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const getMissionTitle = (mission: playerMission) => {
  switch (mission.target) {
    case 'CellResearch':
      return 'Исследование местности';
    case 'TransportationResources':
      return 'Перевозка ресурсов';
    case 'Battle':
      return 'Атака владения';
    default:
      return mission.target || 'Миссия';
  }
};

const getLocationLabel = (location: MissionLocation, withTitle = true) => {
  const cell = location.cellKeyPossession ? `[${location.cellKeyPossession}]` : '';
  const title = location.titlePossession;

  if (withTitle && title && cell) return `${title} ${cell}`;
  return cell || title || '-';
};

const getMissionKey = (mission: playerMission, index: number) =>
  `${mission.target}-${mission.startedAt ?? index}-${mission.exitLocation.cellKeyPossession}-${mission.placeArrival.cellKeyPossession}`;

const getMissionView = (
  mission: playerMission,
  now: number,
  lastUpdate: number | null,
  fixedTimes: { arrivalAt: number; returnAt: number },
) => {
  const serverRemaining = toSeconds(mission.timeRemaining);
  const elapsedSinceUpdate = lastUpdate ? Math.floor((now - lastUpdate) / 1000) : 0;
  const remaining = Math.max(0, serverRemaining - elapsedSinceUpdate);
  const returnSeconds = toSeconds(mission.returnTime);
  const isReturning = remaining <= returnSeconds;

  return {
    remaining,
    isReturning,
    arrivalClock: formatClockFromNow(fixedTimes.arrivalAt, 0),
    returnClock: formatClockFromNow(fixedTimes.returnAt, 0),
    from: isReturning
      ? getLocationLabel(mission.placeArrival, true)
      : getLocationLabel(mission.exitLocation, true),
    to: isReturning
      ? getLocationLabel(mission.exitLocation, true)
      : getLocationLabel(mission.placeArrival, true),
  };
};

const Missions = () => {
  const { missions, isLoading, lastUpdate } = useMissions();
  const [now, setNow] = useState(Date.now());
  const fixedTimesRef = useRef(new Map<string, { arrivalAt: number; returnAt: number }>());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleMissions = useMemo(
    () =>
      missions
        .map((mission, index) => {
          const key = getMissionKey(mission, index);
          const serverRemaining = toSeconds(mission.timeRemaining);
          const returnSeconds = toSeconds(mission.returnTime);
          const fallbackTimes = {
            arrivalAt: now + Math.max(0, serverRemaining - returnSeconds) * 1000,
            returnAt: now + serverRemaining * 1000,
          };
          const fixedTimes = {
            arrivalAt: mission.arrivalAt || fallbackTimes.arrivalAt,
            returnAt: mission.returnAt || fallbackTimes.returnAt,
          };

          if (!fixedTimesRef.current.has(key)) {
            fixedTimesRef.current.set(key, fixedTimes);
          }

          return {
            key,
            mission,
            view: getMissionView(
              mission,
              now,
              lastUpdate,
              fixedTimesRef.current.get(key) ?? fixedTimes,
            ),
          };
        })
        .filter(({ mission, view }) =>
          view.remaining > 0 || (mission.target === 'Battle' && !mission.arrivalResolved)),
    [missions, now, lastUpdate],
  );

  return (
    <div className={styles.Missions}>
      {visibleMissions.length === 0 ? (
        <div className={styles.Missions__empty}>
          <ShieldCheck size={58} strokeWidth={1.2} aria-hidden="true" />
          <h2>Активных миссий нет</h2>
          <p>Новые задания появятся здесь</p>
          {isLoading && <span>Загрузка миссий...</span>}
        </div>
      ) : (
        <div className={styles.Missions__table}>
          <div className={styles.Missions__head}>
            <span>Осталось</span>
            <span>Цель</span>
            <span>Состояние</span>
            <span>Доберутся</span>
            <span>Вернутся</span>
            <span>Откуда</span>
            <span>Куда</span>
          </div>

          <div className={styles.Missions__body}>
            {visibleMissions.map(({ key, mission, view }) => (
              <div
                className={styles.Missions__row}
                key={key}
              >
                <span className={styles.Missions__remaining}>
                  {mission.target === 'Battle' && view.remaining === 0 && !mission.arrivalResolved
                    ? 'Бой...' : formatRemaining(view.remaining)}
                </span>
                <span>{getMissionTitle(mission)}</span>
                <span
                  className={mission.battleReport ? undefined : view.isReturning
                      ? styles.Missions__stateBack
                      : styles.Missions__stateForward}
                  title={mission.battleReport?.error}
                >
                  {mission.battleReport
                    ? mission.battleReport.success
                      ? mission.battleReport.winner === 'a' ? 'Победа'
                        : mission.battleReport.winner === 'b' ? 'Поражение' : 'Ничья'
                      : 'Ошибка боя'
                    : view.isReturning ? '←' : '→'}
                </span>
                <span className={styles.Missions__clock}>{view.arrivalClock}</span>
                <span className={styles.Missions__clock}>{view.returnClock}</span>
                <span>{view.from}</span>
                <span>{view.to}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default Missions;
