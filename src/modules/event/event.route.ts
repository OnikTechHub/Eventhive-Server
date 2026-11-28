import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import {
  createEvent,
  deleteEvent,
  getEventById,
  getEvents,
  updateEvent,
} from './event.controller';

const eventRouter = Router();

eventRouter.post('/', authenticate, authorizeRoles('organizer'), createEvent);
eventRouter.get('/', getEvents);
eventRouter.get('/:id', getEventById);
eventRouter.patch('/:id', authenticate, authorizeRoles('organizer'), updateEvent);
eventRouter.delete('/:id', authenticate, authorizeRoles('organizer'), deleteEvent);

export default eventRouter;
