import { Pool, type PoolClient } from 'pg';
import { env, envError } from './env';

const isLocalDb =
  env.DATABASE_URL.includes('localhost') || env.DATABASE_URL.includes('127.0.0.1');

export const pool = new Pool({
  connectionString: env.DATABASE_URL || undefined,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ssl:
    !env.DATABASE_URL || isLocalDb || env.DATABASE_URL.includes('sslmode=disable')
      ? false
      : { rejectUnauthorized: false },
});

pool.on('error', (err) => {
  console.error('PostgreSQL pool error:', err.message);
});

// users table na thakle create korbe
export async function initUsersTable(db: Pool | PoolClient = pool): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      password TEXT NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

// create events table if not exists
export async function initEventsTable(db: Pool | PoolClient = pool): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS events (
      id SERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL,
      category VARCHAR(100) NOT NULL,
      date TIMESTAMPTZ NOT NULL,
      location VARCHAR(255) NOT NULL,
      total_seats INTEGER NOT NULL CHECK (total_seats > 0),
      available_seats INTEGER NOT NULL CHECK (available_seats >= 0),
      price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
      organizer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_available_le_total CHECK (available_seats <= total_seats)
    );
  `);
}

// create bookings table if not exists
export async function initBookingsTable(db: Pool | PoolClient = pool): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      attendee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tickets_booked INTEGER NOT NULL CHECK (tickets_booked > 0),
      total_price NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
      status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

let initPromise: Promise<void> | null = null;

export function initDatabase(): Promise<void> {
  if (envError) {
    return Promise.reject(new Error(envError));
  }

  if (!initPromise) {
    initPromise = (async () => {
      const check = await pool.query<{
        users_tbl: string | null;
        events_tbl: string | null;
        bookings_tbl: string | null;
      }>(`
        SELECT
          to_regclass('public.users') AS users_tbl,
          to_regclass('public.events') AS events_tbl,
          to_regclass('public.bookings') AS bookings_tbl
      `);

      const row = check.rows[0];
      if (row?.users_tbl && row?.events_tbl && row?.bookings_tbl) {
        return;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(984512)');
        await initUsersTable(client);
        await initEventsTable(client);
        await initBookingsTable(client);
        await client.query('COMMIT');
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore rollback error if connection dropped
        }
        throw err;
      } finally {
        client.release();
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }

  return initPromise;
}
