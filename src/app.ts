import express, { type Express } from 'express';
import { initDatabase, pool } from './config/db';
import { envError } from './config/env';
import { errorMiddleware, notFoundHandler } from './middleware/error.middleware';
import authRouter from './modules/auth/auth.route';
import bookingRouter from './modules/booking/booking.route';
import eventRouter from './modules/event/event.route';

export const app: Express = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Eventhive Server is running',
  });
});

app.get('/health', async (_req, res) => {
  if (envError) {
    res.status(500).json({
      success: false,
      status: 'error',
      message: envError,
    });
    return;
  }

  try {
    await initDatabase();
    await pool.query('SELECT 1');
    res.status(200).json({
      success: true,
      status: 'ok',
      database: 'connected',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Database connection failed';
    console.error('Health check failed:', message);
    res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'disconnected',
    });
  }
});

app.use('/api/v1', async (_req, res, next) => {
  if (envError) {
    res.status(500).json({
      success: false,
      message: envError,
    });
    return;
  }

  await initDatabase();
  next();
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/events', eventRouter);
app.use('/api/v1/bookings', bookingRouter);

app.use(notFoundHandler);
app.use(errorMiddleware);

export default app;
