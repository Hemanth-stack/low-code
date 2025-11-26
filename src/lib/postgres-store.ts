/**
 * Centralized PostgresStore Singleton
 * 
 * Creates a single PostgresStore instance to share across all services
 */

import { PostgresStore, PgVector } from "@mastra/pg";

let postgresStore: PostgresStore | null = null;
let pgVector: PgVector | null = null;

export function getPostgresStore(): PostgresStore {
  if (!postgresStore) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL environment variable is not set");
    }

    postgresStore = new PostgresStore({
      connectionString: process.env.DATABASE_URL,
    });
  }

  return postgresStore;
}

export function getPgVector(): PgVector {
  if (!pgVector) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL environment variable is not set");
    }

    pgVector = new PgVector({
      connectionString: process.env.DATABASE_URL,
    });
  }

  return pgVector;
}
