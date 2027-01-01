import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock3, Minus, Plus, Swords } from 'lucide-react';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import useMissionsStore from '@/store/useMissionsStore';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import { TROOP_CONFIG } from '@/components/shared/TroopCard/troopPresentation';
import { getBattleTravelTime } from './battleTravelTime';
import styles from './BattleFormation.module.sass';

const titles = {
  porter: 'Носильщики', warrior: 'Воины', horseman: 'Всадники',
  archer: 'Лучники', flying: 'Летающие',
} as const;
const units = TROOP_CONFIG.map(({ id }) => ({ type: id, title: titles[id] }));

const speeds = [
  { key: 'slow', label: 'Медленно' },
  { key: 'normal', label: 'Нормально' },
  { key: 'fast', label: 'Ускоренно' },
  { key: 'veryFast', label: 'Быстро' },
] as const;

const quantitySteps = [1, 10, 100, 1000, 10000] as const;

type UnitType = (typeof units)[number]['type'];
type SpeedMode = (typeof speeds)[number]['key'];
type Counts = Partial<Record<UnitType, number>>;
const number = new Intl.NumberFormat('ru-RU');
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dateTime = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

function formatClock(timestamp: number, now: number) {
  return new Date(timestamp).toDateString() === new Date(now).toDateString()
    ? time.format(timestamp)
    : dateTime.format(timestamp);
}

function formatDuration(seconds: number) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor(seconds / 3600) % 24;
  const m = Math.floor(seconds / 60) % 60;
  const s = seconds % 60;
  return (d ? d + ' д. ' : '') + [h, m, s].map(value => String(value).padStart(2, '0')).join(':');
}

const BattleFormation = ({ target }: { target: ICircularMenuContent }) => {
  const profile = useAuthStore(state => state.profile);
  const buildings = useBuildingsStore(state => state.buildings);
  const setBuildings = useBuildingsStore(state => state.setBuildings);
  const setMissions = useMissionsStore(state => state.setMissions);
  const closeModal = useModalStore(state => state.closeModal);
  const [selected, setSelected] = useState<Counts>({});
  const [speedMode, setSpeedMode] = useState<SpeedMode>('fast');
  const [stepSize, setStepSize] = useState<(typeof quantitySteps)[number]>(1);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [now, setNow] = useState(Date.now);
  const origin = profile?.possessions?.find(possession => possession.active) ?? profile?.possessions?.[0];
  const timing = getBattleTravelTime(origin?.cellKey, target.mapCellKey, speedMode, now);
  const hasPlayerTarget = Boolean(target.targetProfileId && target.targetPossessionId);
  const validTarget = hasPlayerTarget || Boolean(target.targetMonsterId);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const available = useMemo(() => {
    const counts: Record<UnitType, number> = { porter: 0, warrior: 0, horseman: 0, archer: 0, flying: 0 };
    for (const building of buildings) {
      const troop = building.combatUnits;
      if (troop && Object.prototype.hasOwnProperty.call(counts, troop.unitType)) {
        const type = troop.unitType as UnitType;
        counts[type] += Math.max(0, Math.floor(troop.alive ?? 0));
      }
    }
    return counts;
  }, [buildings]);

  const selectedCounts = Object.fromEntries(units.map(({ type }) => [
    type, Math.max(0, Math.min(available[type], selected[type] ?? 0)),
  ])) as Record<UnitType, number>;
  const availableTotal = Object.values(available).reduce((sum, count) => sum + count, 0);
  const selectedTotal = Object.values(selectedCounts).reduce((sum, count) => sum + count, 0);
  const canAttack = Boolean(profile?.id && validTarget && selectedTotal > 0) && !sending;

  const changeCount = (type: UnitType, value: string | number) => {
    const count = Number(value);
    setSelected(current => ({
      ...current,
      [type]: Number.isFinite(count)
        ? Math.max(0, Math.min(available[type], Math.floor(count))) : 0,
    }));
  };

  const attack = async () => {
    if (!profile?.id || !canAttack) return;
    setSending(true);
    setError('');
    try {
      const response = await fetch(target.targetMonsterId ? '/api/inbox/battle/attack' : '/api/game/battle/attack', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          ...(target.targetMonsterId
            ? { targetMonsterId: target.targetMonsterId }
            : {
                targetProfileId: target.targetProfileId,
                targetPossessionId: target.targetPossessionId,
              }),
          units: Object.fromEntries(Object.entries(selectedCounts).filter(([, count]) => count > 0)),
          speedMode,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        setError(payload?.error ?? 'Не удалось отправить армию');
        return;
      }
      if (Array.isArray(payload.data?.buildings)) setBuildings(payload.data.buildings);
      if (Array.isArray(payload.data?.missions)) setMissions(payload.data.missions);
      closeModal();
    } catch {
      setError('Не удалось связаться с сервером');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.battle}>
      <section className={styles.route} aria-label="Маршрут боевой миссии">
        <div className={styles.routePanel}>
          <span>Откуда</span>
          <strong>{origin?.title ?? 'Владение'}</strong>
          <small>Координаты: {origin?.cellKey ?? '—'}</small>
        </div>
        <ArrowRight className={styles.routeArrow} aria-hidden="true" size={24} />
        <div className={styles.routePanel}>
          <span>Куда</span>
          <strong>{target.targetPossessionTitle ?? 'Владение'}</strong>
          <small>Координаты: {target.mapCellKey ?? '—'}{target.targetOwnerLogin ? ' · ' + target.targetOwnerLogin : ''}</small>
        </div>
      </section>

      <section className={styles.travel} aria-label="Время похода">
        <div className={styles.travelHeading}>
          <Clock3 size={20} aria-hidden="true" />
          <h2>Скорость похода</h2>
          <span className={styles.estimate}>Время при отправке сейчас</span>
        </div>
        <div className={styles.speeds} role="group" aria-label="Скорость похода">
          {speeds.map(speed => <button key={speed.key} type="button" aria-pressed={speedMode === speed.key}
            onClick={() => { setSpeedMode(speed.key); setNow(Date.now()); }} disabled={sending}>{speed.label}</button>)}
        </div>
        <div className={styles.times}>
          <div className={styles.time}>
            <span>Прибытие</span>
            <strong>{timing ? formatClock(timing.arrivalAt, now) : '—'}</strong>
            <small>В пути: {timing ? formatDuration(timing.outboundSeconds) : '—'}</small>
          </div>
          <div className={styles.time}>
            <span>Возвращение</span>
            <strong>{timing ? formatClock(timing.returnAt, now) : '—'}</strong>
            <small>Туда и обратно: {timing ? formatDuration(timing.totalSeconds) : '—'}</small>
          </div>
        </div>
      </section>

      <section className={styles.army} aria-label="Состав армии">
        <header className={styles.armyHeader}>
          <h2><Swords size={20} aria-hidden="true" /> Выберите отряды</h2>
          <span>Выбрано: <strong>{number.format(selectedTotal)}</strong> / {number.format(availableTotal)}</span>
        </header>
        <div className={styles.selectionControls}>
          <div className={styles.bulkActions} role="group" aria-label="Выбор всех отрядов">
            <button type="button" onClick={() => setSelected({ ...available })} disabled={sending || selectedTotal >= availableTotal}>
              Выбрать всех
            </button>
            <button type="button" onClick={() => setSelected({})} disabled={sending || selectedTotal === 0}>
              Убрать всех
            </button>
          </div>
          <div className={styles.quantitySteps} role="group" aria-label="Шаг изменения количества">
            <span>Шаг:</span>
            {quantitySteps.map(step => <button key={step} type="button" aria-pressed={stepSize === step}
              onClick={() => setStepSize(step)} disabled={sending}>{step}</button>)}
          </div>
        </div>
        <div className={styles.units}>
          {units.map(unit => {
            const count = selectedCounts[unit.type];
            const max = available[unit.type];
            return (
              <div className={styles.unitCard} data-selected={count > 0} key={unit.type}>
                <TroopCard type={unit.type} title={unit.title} variant="large" className={styles.formationTroop}
                  count={number.format(max)} showTitle empty={max === 0}
                  ariaLabel={`${unit.title}: доступно ${number.format(max)}`} />
                <span className={styles.available}>Доступно: {number.format(max)}</span>
                <div className={styles.stepper}>
                  <button type="button" aria-label={'Уменьшить: ' + unit.title} onClick={() => changeCount(unit.type, count - stepSize)} disabled={sending || count <= 0}>
                    <Minus size={16} aria-hidden="true" />
                  </button>
                  <input type="number" min={0} max={max} step={1} value={count} aria-label={'Количество: ' + unit.title}
                    onChange={event => changeCount(unit.type, event.target.value)} disabled={sending || max === 0} />
                  <button type="button" aria-label={'Увеличить: ' + unit.title} onClick={() => changeCount(unit.type, count + stepSize)} disabled={sending || count >= max}>
                    <Plus size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {availableTotal === 0 && <p className={styles.notice}>Нет доступных боевых юнитов</p>}
      </section>

      {error && <p className={styles.error} role="alert">{error}</p>}
      <footer className={styles.actions}>
        <Button type="small" tone="success" onClick={attack} disabled={!canAttack}>
          {sending ? 'Отправка...' : 'Атаковать'}
        </Button>
        <Button type="small" onClick={closeModal} disabled={sending}>Отмена</Button>
      </footer>
    </div>
  );
};

export default BattleFormation;
