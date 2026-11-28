import { Router } from 'express';
import { createEvent, getEvents } from './event.controller';

const eventRouter = Router();

eventRouter.post('/', createEvent);
eventRouter.get('/', getEvents);

export default eventRouter;
