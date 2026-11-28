import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { pool } from '../../config/db';
import { env } from '../../config/env';
import { AppError } from '../../utils/appError';
import type { LoginInput, SignupInput } from './auth.validation';

interface UserRow {
  id: number;
  name: string;
  email: string;
  password: string;
  role: 'attendee' | 'organizer';
  created_at: Date;
  updated_at: Date;
}

type PublicUser = Omit<UserRow, 'password'>;

export async function signupUser(input: SignupInput): Promise<PublicUser> {
  const existing = await pool.query<{ id: number }>(
    'SELECT id FROM users WHERE email = $1',
    [input.email]
  );

  if (existing.rows.length > 0) {
    throw new AppError('Email already registered', 409);
  }

  // password hash 
  const hashedPassword = await bcrypt.hash(input.password, 10);

  const result = await pool.query<PublicUser>(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [input.name, input.email, hashedPassword, input.role]
  );

  return result.rows[0];
}

export async function loginUser(input: LoginInput): Promise<{
  token: string;
  user: {
    id: number;
    name: string;
    email: string;
    role: 'attendee' | 'organizer';
  };
}> {
  const result = await pool.query<UserRow>(
    'SELECT id, name, email, password, role FROM users WHERE email = $1',
    [input.email]
  );

  const user = result.rows[0];
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordMatch = await bcrypt.compare(input.password, user.password);
  if (!isPasswordMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] }
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}
