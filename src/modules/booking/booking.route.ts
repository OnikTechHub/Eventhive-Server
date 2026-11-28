import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { cancelBooking, createBooking, getMyBookings } from './booking.controller';

const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.post('/', createBooking);
bookingRouter.get('/', getMyBookings);
bookingRouter.patch('/:id/cancel', cancelBooking);

export default bookingRouter;
