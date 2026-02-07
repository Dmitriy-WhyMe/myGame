import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useTabs from '@/hooks/useTabs';
import { useAuthStore } from '@/store/stores';

import styles from './StartPage.module.sass';
import { PlayerRace } from '@/types/playerProfileTypes';

type StartPageTab = 'login' | 'register';

export default function StartPage() {
  const navigate = useNavigate();
  const { activeTab, setActiveTab } = useTabs<StartPageTab>('login');

  const status = useAuthStore((s) => s.status);
  const error = useAuthStore((s) => s.error);
  const profile = useAuthStore((s) => s.profile);
  const isWsConnected = useAuthStore((s) => s.isWsConnected);

  const loginValue = useAuthStore((s) => s.loginValue);
  const passwordValue = useAuthStore((s) => s.passwordValue);
  const raceValue = useAuthStore((s) => s.raceValue);
  const settlementTitleValue = useAuthStore((s) => s.settlementTitleValue);

  const setLoginValue = useAuthStore((s) => s.setLoginValue);
  const setPasswordValue = useAuthStore((s) => s.setPasswordValue);
  const setRaceValue = useAuthStore((s) => s.setRaceValue);
  const setSettlementTitleValue = useAuthStore((s) => s.setSettlementTitleValue);

  const initWsListeners = useAuthStore((s) => s.initWsListeners);
  const doRegister = useAuthStore((s) => s.register);
  const doLogin = useAuthStore((s) => s.login);

  useEffect(() => {
    initWsListeners();
  }, [initWsListeners]);

  useEffect(() => {
    if (profile && isWsConnected) {
      navigate('/game');
    }
  }, [profile, isWsConnected, navigate]);

  const disabled = status === 'loading';

  return (
    <div className={styles.mainScreen}>
      <h1>Моё королевство</h1>

      {error && <div>{error}</div>}

      {activeTab === 'register' && (
        <>
          <h2>Регистрация</h2>

          <input
            type="text"
            placeholder="Логин"
            value={loginValue}
            onChange={(e) => setLoginValue(e.target.value)}
            disabled={disabled}
          />
          <input
            type="password"
            placeholder="Пароль"
            value={passwordValue}
            onChange={(e) => setPasswordValue(e.target.value)}
            disabled={disabled}
          />

          <input
            type="text"
            placeholder="Название поселения"
            value={settlementTitleValue}
            onChange={(e) => setSettlementTitleValue(e.target.value)}
            disabled={disabled}
          />

          <select
            value={String(raceValue)}
            onChange={(e) => setRaceValue(e.target.value as PlayerRace)}
            disabled={disabled}
          >
            <option value="Human">Human</option>
            <option value="Elf">Elf</option>
            <option value="Orc">Orc</option>
          </select>

          <div>
            <button
              disabled={disabled}
              onClick={async () => {
                await doRegister();
              }}
            >
              Зарегистрироваться
            </button>

            <button disabled={disabled} onClick={() => setActiveTab('login')}>
              Назад ко входу
            </button>
          </div>
        </>
      )}

      {activeTab === 'login' && (
        <>
          <h2>Вход в игру</h2>

          <input
            type="text"
            placeholder="Логин"
            value={loginValue}
            onChange={(e) => setLoginValue(e.target.value)}
            disabled={disabled}
          />
          <input
            type="password"
            placeholder="Пароль"
            value={passwordValue}
            onChange={(e) => setPasswordValue(e.target.value)}
            disabled={disabled}
          />

          <div>
            <button
              disabled={disabled}
              onClick={async () => {
                await doLogin();
              }}
            >
              Войти в игру
            </button>

            <button disabled={disabled} onClick={() => setActiveTab('register')}>
              Зарегистрироваться
            </button>
          </div>
        </>
      )}
    </div>
  );
}
