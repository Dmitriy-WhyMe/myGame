import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

export function createMiddleware(app: express.Application) {
	app.use(helmet());

	app.use(
		cors({
			origin: process.env.CLIENT_URL || 'http://localhost:5173',
			credentials: true,
		})
	);

	if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));

	app.use(
		'/api/auth',
		rateLimit({
			windowMs: 15 * 60 * 1000,
			max: 100,
			message: 'Слишком много попыток авторизации с этого IP',
		})
	);

	app.use(
		'/api/',
		rateLimit({
			windowMs: 60 * 1000,
			max: 3000,
			skip: (req) => req.originalUrl.startsWith('/api/auth'),
			message: 'Слишком много игровых запросов с этого IP',
		})
	);

	app.use(express.json({ limit: '10mb' }));
	app.use(express.urlencoded({ extended: true, limit: '10mb' }));
	app.use(compression());
}
