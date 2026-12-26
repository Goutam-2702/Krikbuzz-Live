import path from 'node:path';
import dotenv from 'dotenv';

// Load root .env when running from apps/api or monorepo root
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

function getEnv(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const rawOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000';
const allowedOrigins = rawOrigin
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  API_PORT: Number(process.env.PORT ?? process.env.API_PORT ?? '4000'),
  DATABASE_URL: getEnv('DATABASE_URL'),
  JWT_SECRET: getEnv('JWT_SECRET'),
  FRONTEND_ORIGIN: rawOrigin,
  ALLOWED_ORIGINS: allowedOrigins,
  REDIS_URL: process.env.REDIS_URL?.trim() || undefined,
  AI_PROVIDER: (process.env.AI_PROVIDER?.trim().toLowerCase() || 'auto') as
    | 'gemini'
    | 'groq'
    | 'auto'
    | 'fallback',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY?.trim() || undefined,
  GEMINI_MODEL: process.env.GEMINI_MODEL?.trim() || 'gemini-2.0-flash',
  GROQ_API_KEY: process.env.GROQ_API_KEY?.trim() || undefined,
  GROQ_MODEL: process.env.GROQ_MODEL?.trim() || 'llama-3.1-8b-instant',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID?.trim() || undefined,
  SIMULATOR_DISABLED: process.env.SIMULATOR_DISABLED === 'true',
};
