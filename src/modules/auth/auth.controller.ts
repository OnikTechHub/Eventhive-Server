import type { Request, Response } from 'express';
import { loginUser, signupUser } from './auth.service';
import { loginSchema, signupSchema } from './auth.validation';

export async function signup(req: Request, res: Response): Promise<void> {
  const validatedData = signupSchema.parse(req.body ?? {});
  const user = await signupUser(validatedData);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: user,
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const validatedData = loginSchema.parse(req.body ?? {});
  const result = await loginUser(validatedData);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: result,
  });
}
