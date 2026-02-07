import { useEffect } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/store/stores';

export default function AuthLayout() {
  const profile = useAuthStore((s) => s.profile);
  const isWsConnected = useAuthStore((s) => s.isWsConnected);
  const initWsListeners = useAuthStore((s) => s.initWsListeners);
  const connectWsForProfile = useAuthStore((s) => s.connectWsForProfile);
  useEffect(() => {
    initWsListeners();
  }, [initWsListeners]);

  useEffect(() => {
    if (profile?.id) connectWsForProfile(profile.id);
  }, [profile?.id, connectWsForProfile]);

  if (!profile) return <Navigate to="/" replace />;

  if (!isWsConnected) {
    return <div style={{ padding: 16 }}>Подключаемся к серверу...</div>;
  }

  return <Outlet />;
}
