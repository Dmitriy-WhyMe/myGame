import { useKindeAuth } from '@kinde-oss/kinde-auth-react';
import { Navigate } from 'react-router-dom';

import MainLayout from './components/layout/MainLayout';
import MainScreen from './components/pages/home/MainScreen/MainScreen';
import Modal from './components/ui/Modal/Modal';
import CircularMenu from './components/ui/CircularMenu/CircularMenu';
import useAllPossessionsStore from './store/useAllPossessionsStore';

function App() {
	const { possessions } = useAllPossessionsStore();
	console.log(possessions);
	const { isAuthenticated } = useKindeAuth();
	if (!isAuthenticated) return <Navigate to='/auth' />;

	return (
		<MainLayout type='Advanced'>
			<MainScreen />
			<Modal />
			<CircularMenu />
		</MainLayout>
	);
}

export default App;
