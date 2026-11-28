import type { Request, Response } from 'express';
import { createEventService, getEventsService } from './event.service';
import { createEventSchema } from './event.validation';

export async function createEvent(req: Request, res: Response): Promise<void> {
  const validatedData = createEventSchema.parse(req.body ?? {});

  const organizerId = req.user?.id ?? validatedData.organizer_id ?? 1;

  const event = await createEventService(validatedData, organizerId);

  res.status(201).json({
    success: true,
    message: 'Event created successfully',
    data: event,
  });
}

export async function getEvents(req: Request, res: Response): Promise<void> {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const events = await getEventsService(search || undefined);

  res.status(200).json({
    success: true,
    message: 'Events retrieved successfully',
    data: events,
  });
}
