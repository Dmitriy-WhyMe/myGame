import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { PlayerRace, PlayerProfile } from '@/types/PlayerProfileTypes';

type AuthStatus = 'idle' | 'loading' | 'error' | 'success';

interface AuthState {
  status: AuthStatus;
  error: string | null;

  loginValue: string;
  passwordValue: string;
  raceValue: PlayerRace;
  settlementTitleValue: string;

  profile: PlayerProfile | null;

  isWsConnected: boolean;
  activeProfileId: number | null;

  setLoginValue: (v: string) => void;
  setPasswordValue: (v: string) => void;
  setRaceValue: (v: PlayerRace) => void;
  setSettlementTitleValue: (v: string) => void;

  resetAuthForm: () => void;

  initWsListeners: () => void;
  connectWsForProfile: (profileId: number) => void;

  register: () => Promise<boolean>;
  login: () => Promise<boolean>;
  logout: () => void;
  deleteProfile: () => Promise<boolean>;
}

// Authentication and inbox use the same origin (the dev proxy forwards /api).
const LS_PROFILE_KEY = 'mk_profile_v1';

function canUseLocalStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readProfileFromStorage(): PlayerProfile | null {
  if (!canUseLocalStorage()) return null;

  try {
    const raw = window.localStorage.getItem(LS_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerProfile;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof (parsed as any).id !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveProfileToStorage(profile: PlayerProfile) {
  if (!canUseLocalStorage()) return;
  try {
    window.localStorage.setItem(LS_PROFILE_KEY, JSON.stringify(profile));
  } catch {}
}

function clearProfileFromStorage() {
  if (!canUseLocalStorage()) return;
  try {
    window.localStorage.removeItem(LS_PROFILE_KEY);
  } catch {}
}

type ApiEnvelope<T> =
  | T
  | { success: true; data: T }
  | { success: false; error?: string; message?: string };

async function postJson<TResponse, TBody = unknown>(
  url: string,
  body: TBody,
): Promise<TResponse> {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const json: ApiEnvelope<TResponse> | null = await res.json().catch(() => null);

  if (!res.ok) {
    const msg =
      json && typeof json === 'object' && ('error' in json || 'message' in json)
        ? (json as any).error || (json as any).message
        : 'Request failed';
    throw new Error(msg);
  }

  if (json && typeof json === 'object' && 'success' in json) {
    if (!json.success) throw new Error(json.error || json.message || 'Request failed');
    return json.data;
  }

  return json as TResponse;
}

const initialProfile = readProfileFromStorage();
let authListenersInitialized = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  status: initialProfile ? 'success' : 'idle',
  error: null,

  loginValue: '',
  passwordValue: '',
  raceValue: PlayerRace.Knights,
  settlementTitleValue: '',

  profile: initialProfile,

  isWsConnected: false,
  activeProfileId: initialProfile?.id ?? null,

  setLoginValue: (v) => set({ loginValue: v }),
  setPasswordValue: (v) => set({ passwordValue: v }),
  setRaceValue: (v) => set({ raceValue: v }),
  setSettlementTitleValue: (v) => set({ settlementTitleValue: v }),

  resetAuthForm: () =>
    set({
      loginValue: '',
      passwordValue: '',
      raceValue: PlayerRace.Knights,
      settlementTitleValue: '',
    }),

  initWsListeners: () => {
    if (authListenersInitialized) return;
    authListenersInitialized = true;

    wsService.onConnectionChange((connected: boolean) => {
      set({ isWsConnected: connected });
    });

    const p = get().profile;
    if (p?.id) {
      set({ activeProfileId: p.id });
      get().connectWsForProfile(p.id);
    }
  },

  connectWsForProfile: (profileId: number) => {
    // Не дублируем connect если уже подключены к тому же профилю
    if (get().isWsConnected && get().activeProfileId === profileId) return;

    // Если сейчас "connecting/connected" на другой профиль — переподключим.
    // (wsService.connect() сам делает disconnect() внутри)
    set({ activeProfileId: profileId });

    const wsUrl = `ws://localhost:8080/ws?profileId=${profileId}`;
    wsService.connect(wsUrl);
  },

  register: async () => {
    const { loginValue, passwordValue, raceValue, settlementTitleValue } = get();

    if (!loginValue || !passwordValue || !raceValue || !settlementTitleValue) {
      set({ status: 'error', error: 'Заполни все поля' });
      return false;
    }

    set({ status: 'loading', error: null });

    try {
      const profile = await postJson<PlayerProfile>('/api/auth/register', {
        login: loginValue,
        password: passwordValue,
        race: raceValue,
        title: settlementTitleValue,
      });

      saveProfileToStorage(profile);

      set({
        profile,
        status: 'success',
        error: null,
        activeProfileId: profile.id,
      });

      // ✅ reset только после успеха
      get().resetAuthForm();

      // ws connect (wsService сам disconnect/reconnect как надо)
      get().connectWsForProfile(profile.id);

      return true;
    } catch (e: any) {
      set({ status: 'error', error: e?.message || 'Ошибка регистрации' });
      return false;
    }
  },

  login: async () => {
    const { loginValue, passwordValue } = get();

    if (!loginValue || !passwordValue) {
      set({ status: 'error', error: 'Введи логин и пароль' });
      return false;
    }

    set({ status: 'loading', error: null });

    try {
      const profile = await postJson<PlayerProfile>('/api/auth/login', {
        login: loginValue,
        password: passwordValue,
      });

      saveProfileToStorage(profile);

      set({
        profile,
        status: 'success',
        error: null,
        activeProfileId: profile.id,
      });

      // ✅ reset только после успеха
      get().resetAuthForm();

      // ws connect
      get().connectWsForProfile(profile.id);

      return true;
    } catch (e: any) {
      set({ status: 'error', error: e?.message || 'Ошибка входа' });
      return false;
    }
  },

  logout: () => {
    // Clear the private inbox session as well as local game state.
    void fetch('/api/inbox/logout', { method: 'POST', credentials: 'include', keepalive: true }).catch(() => undefined);
    clearProfileFromStorage();
    wsService.disconnect();

    set({
      status: 'idle',
      error: null,
      profile: null,
      isWsConnected: false,
      activeProfileId: null,
    });

    // опционально: чистим форму
    get().resetAuthForm();
  },

  deleteProfile: async () => {
    const { loginValue, passwordValue } = get();

    if (!loginValue || !passwordValue) {
      set({ status: 'error', error: 'Введи логин и пароль для удаления' });
      return false;
    }

    set({ status: 'loading', error: null });

    try {
      await postJson('/api/auth/delete', {
        login: loginValue,
        password: passwordValue,
      });

      clearProfileFromStorage();
      wsService.disconnect();

      set({
        status: 'success',
        error: null,
        profile: null,
        isWsConnected: false,
        activeProfileId: null,
      });

      get().resetAuthForm();
      return true;
    } catch (e: any) {
      set({ status: 'error', error: e?.message || 'Ошибка удаления' });
      return false;
    }
  },
}));
