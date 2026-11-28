import type { Request, Response } from 'express';
import { AppError } from '../../utils/appError';
import {
  cancelBookingService,
  createBookingService,
  getMyBookingsService,
} from './booking.service';
import { createBookingSchema } from './booking.validation';

function parseBookingId(rawId: string | string[] | undefined): number {
  if (typeof rawId !== 'string' || !/^\d+$/.test(rawId)) {
    throw new AppError('Invalid booking id', 400);
  }

  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError('Invalid booking id', 400);
  }

  return id;
}

export async function createBooking(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Unauthorized', 401);
  }

  const validatedData = createBookingSchema.parse(req.body ?? {});
  const booking = await createBookingService(validatedData, req.user.id);

  res.status(201).json({
    success: true,
    message: 'Tickets booked successfully',
    data: booking,
  });
}

export async function getMyBookings(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Unauthorized', 401);
  }

  const bookings = await getMyBookingsService(req.user.id);

  res.status(200).json({
    success: true,
    message: 'Bookings retrieved successfully',
    data: bookings,
  });
}

export async function cancelBooking(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Unauthorized', 401);
  }

  const bookingId = parseBookingId(req.params.id);
  const booking = await cancelBookingService(bookingId, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Booking cancelled successfully',
    data: booking,
  });
}
