import MainLayout from './components/layout/MainLayout';
import MainScreen from './components/pages/home/MainScreen/MainScreen';
import Modal from './components/ui/Modal/Modal';
import CircularMenu from './components/ui/CircularMenu/CircularMenu';
import { useAuthStore } from './store/useAuthStore';

function App() {
  useAuthStore.getState().initWsListeners();

  const profile = useAuthStore((s) => s.profile);

  console.log(profile);
  return (
    <MainLayout type="Advanced">
      <MainScreen />
      <Modal />
      <CircularMenu />
    </MainLayout>
  );
}

export default App;
