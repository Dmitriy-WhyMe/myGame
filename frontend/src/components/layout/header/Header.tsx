import { useKindeAuth } from '@kinde-oss/kinde-auth-react';
import { useEffect } from 'react';
import useResourcesStore from '@/store/useResourcesStore';
import styles from './Header.module.sass';

const Header = () => {
	const { user } = useKindeAuth();
	const {
		resources,
		startGoldProduction,
		startWoodProduction,
		startOreProduction,
		stopProduction,
	} = useResourcesStore();

	useEffect(() => {
		// начало производства при монтировании
		startGoldProduction();
		startWoodProduction();
		startOreProduction();
		return () => stopProduction(); // остановка при размонтировании
	}, []);

	return (
		<div className={styles.header}>
			<div className={styles.row}>
				<div className={styles.resources}>
					<div className={styles.item}>
						Золото: <span>{resources.gold.count.toFixed(0)}</span>
					</div>
					<div className={styles.item}>
						Дерево: <span>{resources.wood.count.toFixed(0)}</span>
					</div>
					<div className={styles.item}>
						Руда: <span>{resources.ore.count.toFixed(0)}</span>
					</div>
				</div>
				<p>Пользователь: {user?.familyName + ' ' + user?.givenName}</p>
			</div>
		</div>
	);
};

export default Header;
