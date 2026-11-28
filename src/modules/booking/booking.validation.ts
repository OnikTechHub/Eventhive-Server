import { z } from 'zod';

export const createBookingSchema = z.object({
  event_id: z.number().int('Event ID must be an integer').positive('Event ID must be positive'),
  tickets_booked: z
    .number()
    .int('Tickets booked must be an integer')
    .positive('Tickets booked must be greater than 0'),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
