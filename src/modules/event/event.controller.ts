import type { Request, Response } from 'express';
import { AppError } from '../../utils/appError';
import {
  createEventService,
  deleteEventService,
  getEventByIdService,
  getEventsService,
  updateEventService,
} from './event.service';
import { createEventSchema, updateEventSchema } from './event.validation';

function parseEventId(rawId: string | string[] | undefined): number {
  if (typeof rawId !== 'string' || !/^\d+$/.test(rawId)) {
    throw new AppError('Invalid event id', 400);
  }

  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError('Invalid event id', 400);
  }

  return id;
}

export async function createEvent(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Unauthorized', 401);
  }

  const validatedData = createEventSchema.parse(req.body ?? {});
  const event = await createEventService(validatedData, req.user.id);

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

export async function getEventById(req: Request, res: Response): Promise<void> {
  const eventId = parseEventId(req.params.id);
  const event = await getEventByIdService(eventId);

  res.status(200).json({
    success: true,
    message: 'Event retrieved successfully',
    data: event,
  });
}

export async function updateEvent(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Unauthorized', 401);
  }

  const eventId = parseEventId(req.params.id);
  const validatedData = updateEventSchema.parse(req.body ?? {});
  const updatedEvent = await updateEventService(eventId, validatedData, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Event updated successfully',
    data: updatedEvent,
  });
}

export async function deleteEvent(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Unauthorized', 401);
  }

  const eventId = parseEventId(req.params.id);
  await deleteEventService(eventId, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Event deleted successfully',
    data: null,
  });
}
