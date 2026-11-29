import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

function cleanEnvValue(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const rawPort = Number(cleanEnvValue(process.env.PORT));
const safePort = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 5000;

const rawNodeEnv = cleanEnvValue(process.env.NODE_ENV);
const safeNodeEnv: 'development' | 'production' | 'test' =
  rawNodeEnv === 'production' || rawNodeEnv === 'test' || rawNodeEnv === 'development'
    ? rawNodeEnv
    : process.env.VERCEL
      ? 'production'
      : 'development';

const requiredSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
      'DATABASE_URL must start with postgres:// or postgresql://'
    ),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
});

const parsedRequired = requiredSchema.safeParse({
  DATABASE_URL: cleanEnvValue(process.env.DATABASE_URL) ?? '',
  JWT_SECRET: cleanEnvValue(process.env.JWT_SECRET) ?? '',
});

let envError: string | null = null;

if (!parsedRequired.success) {
  const details = parsedRequired.error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
  envError = `Server environment error: ${details}`;
  console.error(envError);

  // local e crash kore thamiye dibo, kintu Vercel e process.exit korbo na
  if (!process.env.VERCEL) {
    process.exit(1);
  }
}

export { envError };

export const env = {
  NODE_ENV: safeNodeEnv,
  PORT: safePort,
  DATABASE_URL: parsedRequired.success ? parsedRequired.data.DATABASE_URL : '',
  JWT_SECRET: parsedRequired.success ? parsedRequired.data.JWT_SECRET : '',
  JWT_EXPIRES_IN: cleanEnvValue(process.env.JWT_EXPIRES_IN) || '7d',
};
