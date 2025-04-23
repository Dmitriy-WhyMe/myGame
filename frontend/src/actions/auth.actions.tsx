import { redis } from '@/lib/db';
import { UserProfile } from '@kinde-oss/kinde-auth-react/utils';

export async function checkAuthStatus(user: UserProfile) {
	if (!user) return { success: false };

	const userId = `user:${user.id}`;

	const existingUser = await redis.hgetall(userId);

	// sign up case: bc user is visiting our platform for the first time
	if (!existingUser || Object.keys(existingUser).length === 0) {
		const imgIsNull = user.picture?.includes('gravatar');
		const image = imgIsNull ? '' : user.picture;

		await redis.hset(userId, {
			id: user.id,
			email: user.email,
			name: `${user.givenName} ${user.familyName}`,
			image: image,
		});
	}

	return { success: true };
}
