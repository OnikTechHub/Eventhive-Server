import { env } from './config/env';
import app from './app';
import { initBookingsTable, initEventsTable, initUsersTable, pool } from './config/db';

async function startServer(): Promise<void> {
  try {
    await initUsersTable();
    await initEventsTable();
    await initBookingsTable();
    console.log('Database connected');

    const server = app.listen(env.PORT, () => {
      console.log(`Server is running on http://localhost:${env.PORT}`);
    });

    const shutdown = (signal: string): void => {
      console.log(`${signal} received. Shutting down...`);
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown startup error';
    console.error('Failed to start server:', message);
    process.exit(1);
  }
}

void startServer();
