import App from './app';

const app = new App();
const server = app.start();

let isShuttingDown = false;

async function gracefulShutdown(signal?: string) {
	if (isShuttingDown) return;
	isShuttingDown = true;

	if (signal) console.log(`\n📞 Получен ${signal}`);
	console.log('🛑 Начало graceful shutdown...');

	try {
		await new Promise<void>((resolve, reject) => {
			server.close((err) => (err ? reject(err) : resolve()));
		});

		console.log('✅ HTTP сервер корректно остановлен');
		process.exit(0);
	} catch (error) {
		console.error('❌ Ошибка при graceful shutdown:', error);
		process.exit(1);
	}
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason, promise) => {
	console.error('❌ Unhandled Rejection at:', promise);
	console.error('Reason:', reason);
});

process.on('uncaughtException', (error) => {
	console.error('❌ Uncaught Exception:', error);
	gracefulShutdown('uncaughtException');
});

export { server, app };
