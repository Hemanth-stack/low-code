import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.string().default('3003'),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string(),
  SANDBOX_NAMESPACE: z.string().default('adorable-sandbox'),
  KUBECONFIG: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
});

export function validateEnv() {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    console.error('Environment validation failed:', error);
    process.exit(1);
  }
}

export const config = {
  port: process.env.PORT || 3003,
  databaseUrl: process.env.DATABASE_URL!,
  redisUrl: process.env.REDIS_URL!,
  sandboxNamespace: process.env.SANDBOX_NAMESPACE || 'adorable-sandbox',
  nodeEnv: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
};
