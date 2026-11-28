import { pool } from '../../config/db';
import { AppError } from '../../utils/appError';
import type { CreateBookingInput } from './booking.validation';

export interface BookingRow {
  id: number;
  event_id: number;
  attendee_id: number;
  tickets_booked: number;
  total_price: string;
  status: 'confirmed' | 'cancelled';
  created_at: Date;
  updated_at: Date;
}

export interface BookingWithEvent {
  id: number;
  event: {
    id: number;
    title: string;
    date: Date;
    location: string;
  };
  tickets_booked: number;
  total_price: string;
  status: 'confirmed' | 'cancelled';
  created_at: Date;
}

export async function createBookingService(
  input: CreateBookingInput,
  attendeeId: number
): Promise<BookingRow> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const eventResult = await client.query<{
      id: number;
      date: Date;
      available_seats: number;
      price: string;
      organizer_id: number;
    }>(
      `SELECT id, date, available_seats, price, organizer_id
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [input.event_id]
    );

    const event = eventResult.rows[0];
    if (!event) {
      throw new AppError('Event not found', 404);
    }

    if (event.organizer_id === attendeeId) {
      throw new AppError('Organizers cannot book tickets for their own events', 403);
    }

    // check event date
    if (new Date(event.date) <= new Date()) {
      throw new AppError('Event date has already passed', 400);
    }

    if (event.available_seats < input.tickets_booked) {
      throw new AppError('Insufficient available seats for this event', 400);
    }

    const totalPrice = (Number(event.price) * input.tickets_booked).toFixed(2);

    await client.query(
      `UPDATE events
       SET available_seats = available_seats - $1, updated_at = NOW()
       WHERE id = $2`,
      [input.tickets_booked, input.event_id]
    );

    const bookingResult = await client.query<BookingRow>(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
       VALUES ($1, $2, $3, $4, 'confirmed')
       RETURNING id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at`,
      [input.event_id, attendeeId, input.tickets_booked, totalPrice]
    );

    await client.query('COMMIT');
    return bookingResult.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getMyBookingsService(attendeeId: number): Promise<BookingWithEvent[]> {
  interface BookingJoinRow {
    id: number;
    tickets_booked: number;
    total_price: string;
    status: 'confirmed' | 'cancelled';
    created_at: Date;
    evt_id: number;
    evt_title: string;
    evt_date: Date;
    evt_location: string;
  }

  const result = await pool.query<BookingJoinRow>(
    `SELECT
       b.id,
       b.tickets_booked,
       b.total_price,
       b.status,
       b.created_at,
       e.id AS evt_id,
       e.title AS evt_title,
       e.date AS evt_date,
       e.location AS evt_location
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [attendeeId]
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.evt_id,
      title: row.evt_title,
      date: row.evt_date,
      location: row.evt_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
}

export async function cancelBookingService(
  bookingId: number,
  attendeeId: number
): Promise<BookingRow> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingResult = await client.query<{
      id: number;
      event_id: number;
      attendee_id: number;
      tickets_booked: number;
      status: 'confirmed' | 'cancelled';
      event_date: Date;
    }>(
      `SELECT
         b.id,
         b.event_id,
         b.attendee_id,
         b.tickets_booked,
         b.status,
         e.date AS event_date
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [bookingId]
    );

    const booking = existingResult.rows[0];
    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    if (booking.attendee_id !== attendeeId) {
      throw new AppError('Forbidden', 403);
    }

    if (booking.status === 'cancelled') {
      throw new AppError('Booking is already cancelled', 409);
    }

    // check event date
    if (new Date(booking.event_date) <= new Date()) {
      throw new AppError('Cannot cancel booking after event date has passed', 400);
    }

    const updatedResult = await client.query<BookingRow>(
      `UPDATE bookings
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at`,
      [bookingId]
    );

    // restore seats on cancel
    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1, updated_at = NOW()
       WHERE id = $2`,
      [booking.tickets_booked, booking.event_id]
    );

    await client.query('COMMIT');
    return updatedResult.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
