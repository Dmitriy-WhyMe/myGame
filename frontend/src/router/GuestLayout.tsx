import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/store/stores';

export default function GuestLayout() {
  const profile = useAuthStore((s) => s.profile);

  if (!profile) return <Navigate to="/game" replace />;

  return <Outlet />;
}
