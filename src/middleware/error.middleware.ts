import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/appError';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));

    res.status(400).json({
      success: false,
      message: 'Validation Error',
      errors,
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
    return;
  }

  // invalid JSON body hole 400 dibe
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      success: false,
      message: 'Invalid JSON payload',
    });
    return;
  }

  if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
    res.status(409).json({
      success: false,
      message: 'Email already registered',
    });
    return;
  }

  if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23503') {
    res.status(400).json({
      success: false,
      message: 'Invalid reference ID',
    });
    return;
  }

  if (typeof err === 'object' && err !== null && 'code' in err && err.code === '22003') {
    res.status(400).json({
      success: false,
      message: 'Invalid input',
    });
    return;
  }

  console.error('Unhandled error:', err instanceof Error ? err.message : 'Unknown error');

  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
  });
}
