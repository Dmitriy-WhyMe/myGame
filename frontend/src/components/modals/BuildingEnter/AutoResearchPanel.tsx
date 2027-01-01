import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Compass, Play, Settings, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button/Button';
import { getMaxPlayerMissions } from '@/helpers/getMaxPlayerMissions';
import { useMapStore } from '@/store/useMapStore';
import useScienceStore from '@/store/useScienceStore';
import {
  type AutoResearchAction,
  type AutoResearchFeed,
  type ResearchSpeed,
  RESEARCH_SPEEDS,
  requestAutoResearch,
} from './autoResearchApi';
import styles from './AutoResearchPanel.module.sass';

interface Props {
  profileId: number;
  possessionId: number;
  buildingId: string;
  originCellKey: string;
}

type SectorDraft = {x: string; y: string; speed: ResearchSpeed};
type SettingsDraft = {repeat: boolean; reserve: string};
type ActionPayload = AutoResearchAction extends infer Action
  ? Action extends AutoResearchAction ? Omit<Action, 'buildingId' | 'possessionId'> : never
  : never;

const POLL_MS = 5000;
const DEFAULT_MAP_WIDTH = 70;
const DEFAULT_MAP_HEIGHT = 20;
const DEFAULT_SECTOR_CELLS = 63;

function integerWithin(value: string, min: number, max: number): number | undefined {
  if (!/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}

const AutoResearchPanel = ({profileId, possessionId, buildingId, originCellKey}: Props) => {
  const titleId = useId();
  const settingsId = useId();
  const [feed, setFeed] = useState<AutoResearchFeed | null>(null);
  const [errorText, setErrorText] = useState('');
  const [pending, setPending] = useState<AutoResearchAction['action'] | null>(null);
  const [draft, setDraft] = useState<SectorDraft | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft | null>(null);
  const readController = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const writing = useRef(false);
  const gearRef = useRef<HTMLButtonElement>(null);
  const repeatRef = useRef<HTMLInputElement>(null);
  const mapMeta = useMapStore(state => state.meta);
  const science = useScienceStore(state => state.completedScienceLevels);

  useEffect(() => {
    mounted.current = true;
    const refresh = async () => {
      if (writing.current || readController.current) return;
      const controller = new AbortController();
      readController.current = controller;
      try {
        const response = await requestAutoResearch(profileId, controller.signal);
        if (!controller.signal.aborted && mounted.current && !writing.current) {
          setFeed(response);
          setErrorText('');
        }
      } catch (error) {
        if (!controller.signal.aborted && mounted.current) {
          setErrorText(error instanceof Error ? error.message : 'Не удалось обновить автоисследование.');
        }
      } finally {
        if (readController.current === controller) readController.current = null;
      }
    };
    void refresh();
    const intervalId = window.setInterval(refresh, POLL_MS);
    return () => {
      mounted.current = false;
      readController.current?.abort();
      readController.current = null;
      window.clearInterval(intervalId);
    };
  }, [profileId]);

  const setting = feed?.settings.find(item => item.buildingId === buildingId && item.possessionId === possessionId);
  const active = setting?.active === true;
  const schedulerUnavailable = feed?.schedulerAvailable === false;
  const width = feed?.mapWidth ?? mapMeta?.bigWidth ?? DEFAULT_MAP_WIDTH;
  const height = feed?.mapHeight ?? mapMeta?.bigHeight ?? DEFAULT_MAP_HEIGHT;
  const totalCells = feed?.sectorCellCount ?? (mapMeta ? mapMeta.subCols * mapMeta.subRows : DEFAULT_SECTOR_CELLS);
  const missionLimit = feed?.maxMissionSlots ?? getMaxPlayerMissions(science);
  const [originX, originY] = originCellKey.split('-');
  const currentSector: SectorDraft = {
    x: String(setting?.sectorX ?? integerWithin(originX ?? '', 1, width) ?? 1),
    y: String(setting?.sectorY ?? integerWithin(originY ?? '', 1, height) ?? 1),
    speed: setting?.speedMode ?? 'fast',
  };
  const sector = active ? currentSector : draft ?? currentSector;
  const sectorX = integerWithin(sector.x, 1, width);
  const sectorY = integerWithin(sector.y, 1, height);
  const currentSettings = {
    repeat: setting?.repeat ?? false,
    reserve: String(Math.min(setting?.reservedMissionSlots ?? 2, missionLimit)),
  };
  const validReserve = settingsDraft ? integerWithin(settingsDraft.reserve, 0, missionLimit) : undefined;
  const disabled = !feed || pending !== null;

  const stepCoordinate = (axis: 'x' | 'y', direction: -1 | 1) => {
    const limit = axis === 'x' ? width : height;
    const raw = Number(sector[axis]);
    const next = Number.isSafeInteger(raw) && sector[axis].trim() !== ''
      ? Math.min(limit, Math.max(1, raw + direction))
      : 1;
    setDraft({...sector, [axis]: String(next)});
  };

  const runAction = async (payload: ActionPayload) => {
    if (writing.current) return;
    writing.current = true;
    readController.current?.abort();
    readController.current = null;
    setPending(payload.action);
    setErrorText('');
    try {
      const response = await requestAutoResearch(profileId, undefined, { ...payload, buildingId, possessionId });
      if (!mounted.current) return;
      setFeed(response);
      if (payload.action === 'start') setDraft(null);
      if (payload.action === 'settings') {
        setSettingsDraft(null);
        gearRef.current?.focus();
      }
    } catch (error) {
      if (mounted.current) setErrorText(error instanceof Error ? error.message : 'Изменение не подтверждено сервером.');
    } finally {
      writing.current = false;
      if (mounted.current) setPending(null);
    }
  };

  const closeSettings = () => {
    setSettingsDraft(null);
    gearRef.current?.focus();
  };
  const showSettings = () => {
    setSettingsDraft(currentSettings);
    requestAnimationFrame(() => repeatRef.current?.focus());
  };

  return (
    <section className={styles.panel} aria-labelledby={titleId} aria-busy={pending !== null}>
      <div className={styles.heading}>
        <div>
          <Compass size={21} aria-hidden="true" />
          <h3 id={titleId}>Автоисследование сектора</h3>
        </div>
        <button ref={gearRef} type="button" className={styles.gear}
          aria-label="Настройки автоисследования" title="Настройки автоисследования"
          aria-expanded={settingsDraft !== null}
          aria-controls={settingsDraft ? settingsId : undefined}
          disabled={disabled}
          onClick={() => settingsDraft ? closeSettings() : showSettings()}>
          <Settings size={20} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.controls}>
        <div className={styles.sector}>
          <div className={styles.coordinate}>
            <input id={titleId + '-x'} aria-label="Координата сектора X" title="Координата сектора X" type="number" inputMode="numeric"
              min={1} max={width} step={1} value={sector.x} disabled={disabled || active}
              aria-invalid={sectorX === undefined}
              onChange={event => setDraft({...sector, x: event.target.value})} />
            <span className={styles.coordinateArrows}>
              <button type="button" aria-label="Увеличить координату X" title="Увеличить X"
                disabled={disabled || active || sectorX === width} onClick={() => stepCoordinate('x', 1)}><ChevronUp size={13} aria-hidden="true" /></button>
              <button type="button" aria-label="Уменьшить координату X" title="Уменьшить X"
                disabled={disabled || active || sectorX === 1} onClick={() => stepCoordinate('x', -1)}><ChevronDown size={13} aria-hidden="true" /></button>
            </span>
          </div>
          <span aria-hidden="true">:</span>
          <div className={styles.coordinate}>
            <input id={titleId + '-y'} aria-label="Координата сектора Y" title="Координата сектора Y" type="number" inputMode="numeric"
              min={1} max={height} step={1} value={sector.y} disabled={disabled || active}
              aria-invalid={sectorY === undefined}
              onChange={event => setDraft({...sector, y: event.target.value})} />
            <span className={styles.coordinateArrows}>
              <button type="button" aria-label="Увеличить координату Y" title="Увеличить Y"
                disabled={disabled || active || sectorY === height} onClick={() => stepCoordinate('y', 1)}><ChevronUp size={13} aria-hidden="true" /></button>
              <button type="button" aria-label="Уменьшить координату Y" title="Уменьшить Y"
                disabled={disabled || active || sectorY === 1} onClick={() => stepCoordinate('y', -1)}><ChevronDown size={13} aria-hidden="true" /></button>
            </span>
          </div>
        </div>

        <div className={styles.speeds} role="group" aria-label="Скорость автоисследования">
          {RESEARCH_SPEEDS.map(speed => (
            <button type="button" key={speed.value} aria-pressed={sector.speed === speed.value}
              disabled={disabled || active}
              onClick={() => setDraft({...sector, speed: speed.value})}>{speed.label}</button>
          ))}
        </div>

        {active ? (
          <Button type="small" className={styles.action} disabled={pending !== null} title="Остановить новые отправки. Уже отправленные исследователи продолжат путь."
            onClick={() => void runAction({action: 'stop'})}>
            <Square size={15} aria-hidden="true" />{pending === 'stop' ? 'Остановка…' : 'Стоп'}
          </Button>
        ) : (
          <Button type="small" tone="success" className={styles.action}
            disabled={disabled || sectorX === undefined || sectorY === undefined}
            onClick={() => {
              if (sectorX !== undefined && sectorY !== undefined) {
                void runAction({action: 'start', sectorX, sectorY, speedMode: sector.speed});
              }
            }}>
            <Play size={16} aria-hidden="true" />{pending === 'start' ? 'Запуск…' : 'Старт'}
          </Button>
        )}
      </div>

      <div className={styles.progress} role="status">
        {!feed ? <span>{errorText ? 'Состояние недоступно' : 'Загрузка…'}</span> : <>
          <span className={active && !schedulerUnavailable ? styles.active : styles.inactive}>
            <i aria-hidden="true" />{schedulerUnavailable && active ? 'Ожидание запуска планировщика' : setting?.status === 'completed' ? 'Проход завершён' : active ? (setting?.status === 'waiting' ? 'Ожидание свободных исследователей / мест миссий' : 'Автоисследование включено') : 'Остановлено'}
          </span>
          {setting && (
            <div className={styles.progressDetails}>
              <span>Обработано: <b>{setting.completed} / {totalCells}</b></span>
              <span>{setting.nextCell <= totalCells
                ? <>Следующая ячейка: <b>{setting.nextCell}</b></>
                : (active ? 'Ожидание завершения прохода' : 'Все ячейки пройдены')}</span>
            </div>
          )}
        </>}
      </div>

      {schedulerUnavailable && <p className={styles.error} role="status">Планировщик недоступен. Настройки сохранены.</p>}

      {settingsDraft && (
        <div id={settingsId} className={styles.settings} role="dialog" aria-modal="false"
          aria-label="Настройки автоисследования"
          onKeyDown={event => { if (event.key === 'Escape' && !pending) { event.stopPropagation(); closeSettings(); } }}>
          <div className={styles.settingsHeader}>
            <strong>Настройки автоисследования</strong>
            <button type="button" aria-label="Закрыть настройки автоисследования" disabled={pending !== null} onClick={closeSettings}><X size={20} aria-hidden="true" /></button>
          </div>
          <label className={styles.repeat}>
            <input ref={repeatRef} type="checkbox" checked={settingsDraft.repeat} disabled={pending !== null}
              onChange={event => setSettingsDraft({...settingsDraft, repeat: event.target.checked})} />
            <span>Повторять исследование после завершения сектора</span>
          </label>
          <label className={styles.reserve}>
            <span>Оставлять свободными места для других миссий</span>
            <input type="number" inputMode="numeric" min={0} max={missionLimit} step={1}
              aria-label="Резерв мест для других миссий" value={settingsDraft.reserve} aria-invalid={validReserve === undefined}
              disabled={pending !== null}
              onChange={event => setSettingsDraft({...settingsDraft, reserve: event.target.value})} />
          </label>
                    {pending === 'settings' && <span className={styles.pendingMessage} role="status">Сохранение настроек…</span>}
          <div className={styles.settingsActions}>
            <Button type="small" tone="success" disabled={pending !== null || validReserve === undefined}
              onClick={() => { if (validReserve !== undefined) void runAction({action: 'settings', repeat: settingsDraft.repeat, reservedMissionSlots: validReserve, applyToAll: false}); }}>
              Для этого здания
            </Button>
            <Button type="small" disabled={pending !== null || validReserve === undefined}
              onClick={() => { if (validReserve !== undefined) void runAction({action: 'settings', repeat: settingsDraft.repeat, reservedMissionSlots: validReserve, applyToAll: true}); }}>
              Для всех зданий
            </Button>
          </div>
        </div>
      )}
      {errorText && <p className={styles.error} role="alert">{errorText}</p>}
      {sectorX === undefined || sectorY === undefined ? <p className={styles.error}>Укажите сектор: X от 1 до {width}, Y от 1 до {height}.</p> : null}
    </section>
  );
};

export default AutoResearchPanel;