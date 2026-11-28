import { pool } from '../../config/db';
import { AppError } from '../../utils/appError';
import type { CreateEventInput, UpdateEventInput } from './event.validation';

export interface EventRow {
  id: number;
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  available_seats: number;
  price: string;
  organizer_id: number;
  created_at: Date;
  updated_at: Date;
}

export interface EventWithOrganizer extends EventRow {
  organizer: {
    id: number;
    name: string;
    email: string;
  };
}

const EVENT_COLUMNS =
  'id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at';

function isUndefinedTableError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === '42P01';
}

// bookings table na thakle 0 return korbe
async function getConfirmedBookingsStats(
  eventId: number
): Promise<{ bookingCount: number; ticketsSold: number }> {
  try {
    const result = await pool.query<{ booking_count: number; tickets_sold: number }>(
      `SELECT
         COUNT(*)::int AS booking_count,
         COALESCE(SUM(tickets_booked), 0)::int AS tickets_sold
       FROM bookings
       WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId]
    );
    return {
      bookingCount: result.rows[0].booking_count,
      ticketsSold: result.rows[0].tickets_sold,
    };
  } catch (err) {
    if (isUndefinedTableError(err)) {
      return { bookingCount: 0, ticketsSold: 0 };
    }
    throw err;
  }
}

export async function createEventService(
  input: CreateEventInput,
  organizerId: number
): Promise<EventRow> {
  // shuru te available_seats ar total_seats soman thakbe
  const result = await pool.query<EventRow>(
    `INSERT INTO events (
      title,
      description,
      category,
      date,
      location,
      total_seats,
      available_seats,
      price,
      organizer_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING ${EVENT_COLUMNS}`,
    [
      input.title,
      input.description,
      input.category,
      input.date,
      input.location,
      input.total_seats,
      input.total_seats,
      input.price,
      organizerId,
    ]
  );

  return result.rows[0];
}

export async function getEventsService(search?: string): Promise<EventRow[]> {
  if (search) {
    // search by title or description
    const result = await pool.query<EventRow>(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [`%${search}%`]
    );
    return result.rows;
  }

  const result = await pool.query<EventRow>(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     ORDER BY created_at DESC`
  );
  return result.rows;
}

export async function getEventByIdService(eventId: number): Promise<EventWithOrganizer> {
  interface EventJoinRow extends EventRow {
    org_id: number;
    org_name: string;
    org_email: string;
  }

  const result = await pool.query<EventJoinRow>(
    `SELECT
       e.id,
       e.title,
       e.description,
       e.category,
       e.date,
       e.location,
       e.total_seats,
       e.available_seats,
       e.price,
       e.organizer_id,
       e.created_at,
       e.updated_at,
       u.id AS org_id,
       u.name AS org_name,
       u.email AS org_email
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [eventId]
  );

  const row = result.rows[0];
  if (!row) {
    throw new AppError('Event not found', 404);
  }

  const { org_id, org_name, org_email, ...eventData } = row;
  return {
    ...eventData,
    organizer: {
      id: org_id,
      name: org_name,
      email: org_email,
    },
  };
}

export async function updateEventService(
  eventId: number,
  input: UpdateEventInput,
  organizerId: number
): Promise<EventRow> {
  // check if event exists
  const existing = await pool.query<{ id: number; organizer_id: number }>(
    'SELECT id, organizer_id FROM events WHERE id = $1',
    [eventId]
  );

  const event = existing.rows[0];
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  // check event owner
  if (event.organizer_id !== organizerId) {
    throw new AppError('Forbidden: you can only manage your own events', 403);
  }

  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  const updatableKeys: Array<keyof Omit<UpdateEventInput, 'total_seats'>> = [
    'title',
    'description',
    'category',
    'date',
    'location',
    'price',
  ];

  for (const key of updatableKeys) {
    const val = input[key];
    if (val !== undefined) {
      fields.push(`${key} = $${paramIndex}`);
      values.push(val);
      paramIndex++;
    }
  }

  if (input.total_seats !== undefined) {
    // calculate available seats after sold tickets
    const { ticketsSold } = await getConfirmedBookingsStats(eventId);
    const availableSeats = input.total_seats - ticketsSold;

    if (availableSeats < 0) {
      throw new AppError('Total seats cannot be less than already booked tickets', 400);
    }

    fields.push(`total_seats = $${paramIndex}`);
    values.push(input.total_seats);
    paramIndex++;

    fields.push(`available_seats = $${paramIndex}`);
    values.push(availableSeats);
    paramIndex++;
  }

  fields.push('updated_at = NOW()');
  values.push(eventId);

  const result = await pool.query<EventRow>(
    `UPDATE events
     SET ${fields.join(', ')}
     WHERE id = $${paramIndex}
     RETURNING ${EVENT_COLUMNS}`,
    values
  );

  return result.rows[0];
}

export async function deleteEventService(eventId: number, organizerId: number): Promise<void> {
  // check if event exists
  const existing = await pool.query<{ id: number; organizer_id: number }>(
    'SELECT id, organizer_id FROM events WHERE id = $1',
    [eventId]
  );

  const event = existing.rows[0];
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  // check event owner
  if (event.organizer_id !== organizerId) {
    throw new AppError('Forbidden: you can only manage your own events', 403);
  }

  const { bookingCount } = await getConfirmedBookingsStats(eventId);
  if (bookingCount > 0) {
    throw new AppError('Cannot delete event with confirmed bookings', 400);
  }

  await pool.query('DELETE FROM events WHERE id = $1', [eventId]);
}
