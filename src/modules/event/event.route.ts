import { Router } from 'express';
import {
  createEvent,
  deleteEvent,
  getEventById,
  getEvents,
  updateEvent,
} from './event.controller';

const eventRouter = Router();

eventRouter.post('/', createEvent);
eventRouter.get('/', getEvents);
eventRouter.get('/:id', getEventById);
eventRouter.patch('/:id', updateEvent);
eventRouter.delete('/:id', deleteEvent);

export default eventRouter;
