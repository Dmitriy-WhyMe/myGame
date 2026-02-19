import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import StartPage from './pages/StartPage/StartPage';
import GameApp from './App';
import AuthLayout from './router/AuthLayout';
import GuestLayout from './router/GuestLayout';
import MapGenerator from './components/pages/mapGenerator/MapGenerator';
import GlobalMap from './components/pages/globalMap/globalMap';

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <Routes>
      {/* guest zone */}
      <Route element={<GuestLayout />}>
        <Route path="/" element={<StartPage />} />
      </Route>

      <Route element={<GuestLayout />}>
        <Route path="/mapGenerator" element={<MapGenerator />} />
      </Route>

      {/* auth zone */}
      <Route element={<AuthLayout />}>
        <Route path="/game/*" element={<GameApp />} />
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/globalMap" element={<GlobalMap />} />
      </Route>

      {/* fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>,
);
