import { useEffect, useState } from 'react';
import { ArrowRight, Backpack, Clock3, Minus, Plus, Swords } from 'lucide-react';
import { useAuthStore, useBuildingsStore, useModalStore } from '@/store/stores';
import useMissionsStore from '@/store/useMissionsStore';
import useSpyViewStore from '@/store/useSpyViewStore';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import { TROOP_CONFIG } from '@/components/shared/TroopCard/troopPresentation';
import { getBattleTravelTime } from './battleTravelTime';
import { useBattleArmy } from './useBattleArmy';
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

type SpeedMode = (typeof speeds)[number]['key'];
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
  const setBuildings = useBuildingsStore(state => state.setBuildings);
  const setMissions = useMissionsStore(state => state.setMissions);
  const closeModal = useModalStore(state => state.closeModal);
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

  const { ready, capacity, available, selectedCounts, selectAll, clearSelection, changeCount, getSendCounts }
    = useBattleArmy(profile?.id, origin?.id);
  const availableTotal = Object.values(available).reduce((sum, count) => sum + count, 0);
  const selectedTotal = Object.values(selectedCounts).reduce((sum, count) => sum + count, 0);
  const canAttack = Boolean(profile?.id && validTarget && selectedTotal > 0) && !sending;

  const attack = async () => {
    if (!profile?.id || !canAttack) return;
    const confirmedCounts = getSendCounts();
    if (!confirmedCounts || !Object.values(confirmedCounts).some(count => count > 0)) return;
    const openedModal = useModalStore.getState().modalContent;
    const stillCurrent = () => {
      const current = useAuthStore.getState().profile;
      const city = current?.possessions?.find(p => p.active) ?? current?.possessions?.[0];
      return current?.id === profile.id && city?.id === origin?.id && !useSpyViewStore.getState().isViewing
        && useModalStore.getState().modalContent === openedModal;
    };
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
          units: Object.fromEntries(Object.entries(confirmedCounts).filter(([, count]) => count > 0)),
          speedMode,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!stillCurrent()) return;
      if (!response.ok || !payload?.success) {
        setError(payload?.error ?? 'Не удалось отправить армию');
        return;
      }
      if (Array.isArray(payload.data?.buildings)) setBuildings(payload.data.buildings);
      if (Array.isArray(payload.data?.missions)) setMissions(payload.data.missions);
      closeModal();
    } catch {
      if (stillCurrent()) setError('Не удалось связаться с сервером');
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
          <div className={styles.armySummary}>
            <span>Выбрано: <strong>{number.format(selectedTotal)}</strong> / {ready ? number.format(availableTotal) : '—'}</span>
            <span title="Общая вместимость до боя. Добыча зависит от выживших войск и ресурсов цели.">
              <Backpack size={16} aria-hidden="true" /> Грузоподъёмность: <strong>{capacity === null ? '—' : number.format(capacity)}</strong>
            </span>
          </div>
        </header>
        <div className={styles.selectionControls}>
          <div className={styles.bulkActions} role="group" aria-label="Выбор всех отрядов">
            <button type="button" onClick={selectAll} disabled={sending || selectedTotal >= availableTotal}>
              Выбрать всех
            </button>
            <button type="button" onClick={clearSelection} disabled={sending || selectedTotal === 0}>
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
                  count={ready ? number.format(max) : '—'} empty={max === 0}
                  ariaLabel={ready ? `${unit.title}: доступно ${number.format(max)}` : `${unit.title}: количество уточняется`} />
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
        {!ready ? <p className={styles.notice}>Уточняем состав армии…</p>
          : availableTotal === 0 && <p className={styles.notice}>Нет доступных боевых юнитов</p>}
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
