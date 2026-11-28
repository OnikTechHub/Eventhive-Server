import { pool } from '../../config/db';
import type { CreateEventInput } from './event.validation';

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
    RETURNING id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at`,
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
      `SELECT id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at
       FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [`%${search}%`]
    );
    return result.rows;
  }

  const result = await pool.query<EventRow>(
    `SELECT id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at
     FROM events
     ORDER BY created_at DESC`
  );
  return result.rows;
}
