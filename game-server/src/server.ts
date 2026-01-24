import App from './app';

// Создание экземпляра приложения
const app = new App();

// Запускаем сервер
const server = app.start();

// Обработка сигналов завершения работы
const gracefulShutdown = async () => {
	console.log('\n🛑 Начало graceful shutdown...');
	await app.gracefulShutdown();
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Обработка необработанных ошибок
process.on('unhandledRejection', (reason, promise) => {
	console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
	console.error('Uncaught Exception:', error);
	setTimeout(() => process.exit(1), 1000);
});

// Экспортируем для тестов или других модулей
export { server, app };
