import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ShieldCheck } from 'lucide-react';
import Accordion from '@/components/ui/Accordion/Accordion';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import MissionComposition from './MissionComposition';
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

const sortLabels = {
  remaining: 'Осталось',
  type: 'Цель',
} as const;
type SortKey = keyof typeof sortLabels;
type SortDirection = 'asc' | 'desc';
type MissionSort = { key: SortKey; direction: SortDirection };
const missionCollator = new Intl.Collator('ru', { numeric: true });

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
  const isReturning = mission.target === 'Battle'
    ? mission.arrivalResolved === true
    : remaining <= returnSeconds;
  const waitingBattle = mission.target === 'Battle' && !mission.arrivalResolved && remaining <= returnSeconds;
  const waitingReturn = mission.target === 'Battle' && mission.arrivalResolved === true && remaining === 0;

  return {
    remaining,
    isReturning,
    waitingBattle,
    waitingReturn,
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
  const [sort, setSort] = useState<MissionSort>({ key: 'remaining', direction: 'asc' });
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
          view.remaining > 0 || (mission.target === 'Battle' && (!mission.arrivalResolved || mission.pendingBattleLoot !== undefined))),
    [missions, now, lastUpdate],
  );

  const sortedMissions = useMemo(() => [...visibleMissions].sort((a, b) => {
    let compared: number;
    switch (sort.key) {
      case 'remaining':
        compared = a.view.remaining - b.view.remaining;
        break;
      case 'type':
        compared = missionCollator.compare(getMissionTitle(a.mission), getMissionTitle(b.mission));
        break;
    }
    // Within a mission type, keep the nearest completion first. A stable final
    // tie-breaker keeps open accordions and identical deadlines in place on updates.
    return (sort.direction === 'asc' ? compared : -compared)
      || a.view.remaining - b.view.remaining || a.key.localeCompare(b.key);
  }), [visibleMissions, sort]);

  function changeSort(key: SortKey) {
    setSort(current => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  }

  const sortHeader = (key: SortKey) => {
    const active = sort.key === key;
    const Icon = active ? (sort.direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
    return (
      <button type="button" className={styles.Missions__sortHeader}
        data-sort-key={key} aria-pressed={active}
        aria-label={`Сортировать: ${sortLabels[key]}${active ? (sort.direction === 'asc' ? ', по возрастанию' : ', по убыванию') : ''}`}
        title={active && sort.direction === 'asc' ? 'По убыванию' : 'По возрастанию'}
        onClick={() => changeSort(key)}>
        <span>{sortLabels[key]}</span>
        <Icon size={14} aria-hidden="true" />
      </button>
    );
  };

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
            {sortHeader('remaining')}
            {sortHeader('type')}
            <span>Состояние</span>
            <span>Доберутся</span>
            <span>Вернутся</span>
            <span>Откуда</span>
            <span>Куда</span>
          </div>
          <div className={styles.Missions__mobileSort}>
            <label>
              Сортировка
              <select aria-label="Сортировка миссий" value={sort.key}
                onChange={event => setSort({ key: event.target.value as SortKey, direction: 'asc' })}>
                {Object.entries(sortLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
              </select>
            </label>
            <button type="button" aria-label={sort.direction === 'asc' ? 'Сортировка по возрастанию, изменить порядок' : 'Сортировка по убыванию, изменить порядок'}
              title="Изменить порядок" onClick={() => changeSort(sort.key)}>
              {sort.direction === 'asc' ? <ArrowUp size={18} aria-hidden="true" /> : <ArrowDown size={18} aria-hidden="true" />}
            </button>
          </div>

          <div className={styles.Missions__body}>
            <Accordion variant="table" ariaLabel="Активные миссии" items={sortedMissions.map(({ key, mission, view }) => {
              const battle = mission.target === 'Battle';
              return {
                id: key,
                expandable: battle,
                title: (open: boolean) => {
                  const row = (
                    <span className={styles.Missions__row}>
                      <span className={styles.Missions__remaining} data-label="Осталось">
                        {view.waitingBattle && view.remaining === 0 ? 'Бой...' : view.waitingReturn ? 'Возврат...' : formatRemaining(view.remaining)}
                      </span>
                      <span data-label="Цель">{getMissionTitle(mission)}</span>
                      <span
                        data-label="Состояние"
                        className={view.isReturning ? styles.Missions__stateBack : styles.Missions__stateForward}
                        role="img"
                        aria-label={view.isReturning ? 'Домой' : 'К цели'}
                        title={view.isReturning ? 'Домой' : 'К цели'}
                      >
                        {view.isReturning ? '←' : '→'}
                      </span>
                      <span className={styles.Missions__clock} data-label="Доберутся">{view.arrivalClock}</span>
                      <span className={styles.Missions__clock} data-label="Вернутся">{view.returnClock}</span>
                      <span data-label="Откуда">{view.from}</span>
                      <span data-label="Куда">{view.to}</span>
                    </span>
                  );
                  return battle && !open ? (
                    <Tooltip className={styles.Missions__rowTooltip}
                      content={<MissionComposition mission={mission} compact />} anchor="cursor" maxWidth={670} tooltipClassName={styles.Missions__tooltip}>
                      {row}
                    </Tooltip>
                  ) : row;
                },
                content: battle ? <MissionComposition mission={mission} /> : null,
              };
            })} />
          </div>
        </div>
      )}
    </div>
  );
};

export default Missions;
