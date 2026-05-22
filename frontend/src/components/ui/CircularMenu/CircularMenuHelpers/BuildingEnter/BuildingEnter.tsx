import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthStore, useModalStore } from '@/store/stores';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import styles from './BuildingEnter.module.sass';
import { Button } from '@/components/ui/button/Button';
import { TypeBuilding } from '@/types/GlobalTypes';
import { PlayerProfile } from '@/types/PlayerProfileTypes';
import { wsService } from '@/services/wsService';

interface BuildingEnterProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
}

const BuildingEnter = ({ CircularMenuContent, onClose }: BuildingEnterProps) => {
  const { closeModal, openModal } = useModalStore();
  const profile = useAuthStore((s) => s.profile);

  const {
    idBuildingBackend,
    titleBuilding,
    lvlBuilding,
    imageUrlBuilding,
    numberCell,
    typeBuilding,
    levelsBuilding,
    idBuilding,
    researchersBuilding,
  } = CircularMenuContent;

  const currentLevel = useMemo(
    () => levelsBuilding?.find((lvl) => lvl.level === lvlBuilding),
    [levelsBuilding, lvlBuilding],
  );

  console.log(researchersBuilding?.trainingInProgress);
  const EnterToBuilding = useCallback(() => {
    const modalContent = (
      <div className={styles.ModalEnterBuilding}>
        <h2>
          {titleBuilding} [{lvlBuilding} ур]
        </h2>

        {imageUrlBuilding && (
          <img
            src={imageUrlBuilding}
            alt=""
            loading="lazy"
            className={styles.ModalEnterBuilding__img}
          />
        )}

        <div className={styles.ModalEnterBuilding__cellsNumber}>Ячейка {numberCell}</div>

        <ExtractionInfo
          typeBuilding={typeBuilding}
          extractionSpeedPerHour={currentLevel?.extractionSpeedPerHour ?? 0}
          numberOfWorkers={currentLevel?.numberOfWorkers ?? 0}
        />

        <StorageInfo
          titleBuilding={titleBuilding}
          capacity={currentLevel?.capacity ?? 0}
        />

        <HomeInfo
          titleBuilding={titleBuilding}
          accommodatesPeople={currentLevel?.accommodatesPeople ?? 0}
          populationGrowth={currentLevel?.populationGrowth ?? 0}
        />

        <ResearcherOrder
          titleBuilding={titleBuilding}
          imageUrlBuilding={imageUrlBuilding}
          profile={profile}
          buildingId={idBuildingBackend}
          lvlBuilding={lvlBuilding}
          maxResearchers={currentLevel?.numberResearchers ?? 0}
          aliveResearchers={researchersBuilding?.aliveResearchers ?? 0}
          trainingResearchers={researchersBuilding?.trainingInProgress ?? 0}
          trainingResearchersTime={researchersBuilding?.nextReadyAt ?? 0}
        />

        <div className={styles.ModalEnterBuilding__btns}>
          <Button type="small" onClick={closeModal}>
            ОК
          </Button>
        </div>
      </div>
    );

    openModal(modalContent, 'default');
    onClose();
  }, [
    closeModal,
    openModal,
    onClose,
    titleBuilding,
    lvlBuilding,
    imageUrlBuilding,
    numberCell,
    typeBuilding,
    currentLevel,
    profile,
    idBuilding,
    researchersBuilding,
  ]);

  return <button onClick={EnterToBuilding}>Войти</button>;
};

export default BuildingEnter;

/* ---------------- blocks ---------------- */

type ExtractionInfoProps = {
  typeBuilding: TypeBuilding | undefined;
  extractionSpeedPerHour: number;
  numberOfWorkers: number;
};

const ExtractionInfo = ({
  typeBuilding,
  extractionSpeedPerHour,
  numberOfWorkers,
}: ExtractionInfoProps) => {
  if (typeBuilding !== TypeBuilding.Extraction) return null;

  return (
    <div className={styles.ModalEnterBuilding__infoBlock}>
      <p>Добывает: {extractionSpeedPerHour} / час</p>
      <p>Работает людей: {numberOfWorkers}</p>
    </div>
  );
};

type StorageInfoProps = {
  titleBuilding: string | undefined;
  capacity: number;
};

const StorageInfo = ({ titleBuilding, capacity }: StorageInfoProps) => {
  if (titleBuilding !== 'Склад') return null;

  return (
    <div className={styles.ModalEnterBuilding__infoBlock}>
      <p>Вмещает ресурсы: {capacity}</p>
    </div>
  );
};

type HomeInfoProps = {
  titleBuilding: string | undefined;
  accommodatesPeople: number;
  populationGrowth: number;
};

const HomeInfo = ({
  titleBuilding,
  accommodatesPeople,
  populationGrowth,
}: HomeInfoProps) => {
  if (titleBuilding !== 'Жилище') return null;

  return (
    <div className={styles.ModalEnterBuilding__infoBlock}>
      <p>Жилых мест: {accommodatesPeople}</p>
      <p>Прирост: {populationGrowth} / час</p>
    </div>
  );
};

/* ---------------- researcher order ---------------- */

type ResearcherOrderProps = {
  titleBuilding: string | undefined;
  imageUrlBuilding?: string | null;
  profile: PlayerProfile | null;
  buildingId: string | null;
  lvlBuilding: number;
  maxResearchers: number;
  aliveResearchers: number;
  trainingResearchers: number;
  trainingResearchersTime: number;
};

const ResearcherOrder = ({
  titleBuilding,
  imageUrlBuilding,
  profile,
  buildingId,
  maxResearchers,
  aliveResearchers,
  trainingResearchers,
  trainingResearchersTime,
}: ResearcherOrderProps) => {
  const [count, setCount] = useState('1');
  const [currentAliveResearchers, setCurrentAliveResearchers] = useState(aliveResearchers);
  const [currentTrainingResearchers, setCurrentTrainingResearchers] =
    useState(trainingResearchers);
  const [currentTrainingResearchersTime, setCurrentTrainingResearchersTime] =
    useState(trainingResearchersTime);
  const [isLoading, setIsLoading] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    setCurrentAliveResearchers(aliveResearchers);
    setCurrentTrainingResearchers(trainingResearchers);
    setCurrentTrainingResearchersTime(trainingResearchersTime);
  }, [aliveResearchers, trainingResearchers, trainingResearchersTime]);

  useEffect(() => {
    if (!buildingId) return;

    const unsubscribe = wsService.on('game-update', (data: unknown) => {
      if (!data || typeof data !== 'object' || !('buildings' in data)) return;

      const buildings = (data as { buildings?: unknown }).buildings;
      if (!Array.isArray(buildings)) return;

      const updatedBuilding = buildings.find(
        (building): building is {
          id: string;
          researchers?: {
            aliveResearchers?: number;
            trainingInProgress?: number;
            nextReadyAt?: number;
          };
        } =>
          Boolean(building) &&
          typeof building === 'object' &&
          'id' in building &&
          (building as { id?: unknown }).id === buildingId,
      );

      const researchers = updatedBuilding?.researchers;
      if (!researchers) return;

      setCurrentAliveResearchers(researchers.aliveResearchers ?? 0);
      setCurrentTrainingResearchers(researchers.trainingInProgress ?? 0);
      setCurrentTrainingResearchersTime(researchers.nextReadyAt ?? 0);
    });

    return unsubscribe;
  }, [buildingId]);

  const freeSlots = Math.max(0, maxResearchers - currentAliveResearchers);

  const parsedCount = useMemo(() => {
    const n = Number(count);
    return Number.isFinite(n) ? n : 0;
  }, [count]);

  const onOrder = useCallback(async () => {
    setErrorText('');

    const profileId = profile?.id;

    if (!profileId) return setErrorText('Не найден profileId');
    if (!buildingId) return setErrorText('Не найден buildingId');

    if (!Number.isInteger(parsedCount) || parsedCount <= 0) {
      return setErrorText('Укажите целое количество больше 0');
    }

    if (parsedCount > freeSlots) {
      return setErrorText(`Недостаточно мест. Доступно: ${freeSlots}`);
    }

    try {
      setIsLoading(true);

      const res = await fetch('/api/game/buildings/researchers/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId,
          buildingId,
          count: parsedCount,
        }),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || `Ошибка запроса: ${res.status}`);
      }

      const payload = await res.json().catch(() => null);
      const nextResearchers = payload?.data?.building?.researchers;

      setCount('1');

      if (nextResearchers) {
        setCurrentAliveResearchers(nextResearchers.aliveResearchers ?? 0);
        setCurrentTrainingResearchers(nextResearchers.trainingInProgress ?? 0);
        setCurrentTrainingResearchersTime(nextResearchers.nextReadyAt ?? 0);
      }
    } catch (e) {
      setErrorText(e instanceof Error ? e.message : 'Неизвестная ошибка');
    } finally {
      setIsLoading(false);
    }
  }, [profile?.id, buildingId, parsedCount, freeSlots]);

  if (titleBuilding !== 'Исследовательский корпус') return null;

  return (
    <div className={styles.ResearcherBlock}>
      <div className={styles.ResearcherBlock__section}>
        <div className={styles.ResearcherBlock__img}>
          {imageUrlBuilding && <img src={imageUrlBuilding} alt="" loading="lazy" />}
          <span>Исследователь</span>
          <p>
            {currentAliveResearchers}/{maxResearchers}
          </p>
        </div>

        <div className={styles.ResearcherBlock__info}>
          <div className={styles.ResearcherBlock__order}>
            <p>Количество</p>

            <input
              type="number"
              min={0}
              max={freeSlots}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              disabled={isLoading}
            />

            <Button
              type="small"
              onClick={onOrder}
              disabled={isLoading || freeSlots === 0}
            >
              {isLoading ? '...' : 'Заказать'}
            </Button>
          </div>
          <div>Стоимость: 1000 золота и 100 свободных людей</div>
          <div>Время тренировки: 30 секунд</div>
        </div>
      </div>
      <div className={styles.ResearcherBlock__training}>
        <p>Заказано: {currentTrainingResearchers}</p>
        {currentTrainingResearchersTime ? (
          <p>Будет готов: {new Date(currentTrainingResearchersTime).toLocaleString()}</p>
        ) : (
          <></>
        )}
      </div>
      {errorText && <div className={styles.ResearcherBlock__error}>{errorText}</div>}
    </div>
  );
};
