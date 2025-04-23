import { useKindeAuth } from '@kinde-oss/kinde-auth-react';
import useResourcesStore from '@/store/useResourcesStore';

import styles from './Header.module.sass';

const Header = () => {
	const { user } = useKindeAuth();
	const { resources } = useResourcesStore();

	return (
		<div className={styles.header}>
			<div className={styles.row}>
				<div className={styles.resources}>
					<div className={styles.item}>
						Золото: <span>{resources.gold.count}</span>
					</div>
					<div className={styles.item}>
						Дерево: <span>{resources.wood.count}</span>
					</div>
					<div className={styles.item}>
						Руда: <span>{resources.ore.count}</span>
					</div>
				</div>

				<p>Пользователь: {user?.familyName + ' ' + user?.givenName}</p>
			</div>
		</div>
	);
};

export default Header;
