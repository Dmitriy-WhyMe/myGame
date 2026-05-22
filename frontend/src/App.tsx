import MainLayout from './components/layout/MainLayout';
import MainScreen from './components/pages/home/MainScreen/MainScreen';
import { useAuthStore } from './store/useAuthStore';

function App() {
  useAuthStore.getState().initWsListeners();

  return (
    <MainLayout type="Advanced">
      <MainScreen />
    </MainLayout>
  );
}

export default App;
