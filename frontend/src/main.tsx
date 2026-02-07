import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import StartPage from './pages/StartPage/StartPage';
import GameApp from './App';
import AuthLayout from './router/AuthLayout';
import GuestLayout from './router/GuestLayout';

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <Routes>
      {/* guest zone */}
      <Route element={<GuestLayout />}>
        <Route path="/" element={<StartPage />} />
      </Route>

      {/* auth zone */}
      <Route element={<AuthLayout />}>
        <Route path="/game/*" element={<GameApp />} />
      </Route>

      {/* fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>,
);
