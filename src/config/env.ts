import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
      'DATABASE_URL must start with postgres:// or postgresql://'
    ),
  JWT_SECRET: z.string().trim().min(1, 'JWT_SECRET is required'),
  JWT_EXPIRES_IN: z.string().trim().min(1, 'JWT_EXPIRES_IN is required').default('7d'),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('Invalid environment variables:');
  for (const issue of parsedEnv.error.issues) {
    const key = issue.path.join('.') || 'env';
    console.error(`- ${key}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsedEnv.data;
