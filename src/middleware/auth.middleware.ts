import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/appError';

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    next(new AppError('Unauthorized', 401));
    return;
  }

  // Bearer token hole alada korbo, na hole direct token dhorbo
  const parts = authHeader.trim().split(' ');
  const token =
    parts.length === 2 && parts[0].toLowerCase() === 'bearer'
      ? parts[1]
      : authHeader.trim();

  if (!token) {
    next(new AppError('Unauthorized', 401));
    return;
  }

  try {
    // jwt verify kore req.user e id ar role bosabo
    const payload = jwt.verify(token, env.JWT_SECRET) as {
      id?: number;
      role?: 'attendee' | 'organizer';
    };

    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.id !== 'number' ||
      (payload.role !== 'attendee' && payload.role !== 'organizer')
    ) {
      next(new AppError('Unauthorized', 401));
      return;
    }

    req.user = {
      id: payload.id,
      role: payload.role,
    };

    next();
  } catch {
    next(new AppError('Unauthorized', 401));
  }
};

export const authorizeRoles = (...allowedRoles: Array<'attendee' | 'organizer'>) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Unauthorized', 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('Forbidden', 403));
      return;
    }

    next();
  };
};