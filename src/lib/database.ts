/**
 * Database Connection Singleton
 * 
 * This module ensures we only create one database connection instance
 * to avoid memory leaks and connection issues.
 */

import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

let db: NodePgDatabase | null = null;
let pool: Pool | null = null;

export function getDatabase(): NodePgDatabase {
  if (!db) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL environment variable is not set");
    }

    // Create connection pool
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      // Connection pool settings
      max: 10, // Maximum number of connections in the pool
      idleTimeoutMillis: 30000, // Close connections after 30 seconds of inactivity
      connectionTimeoutMillis: 2000, // Timeout for new connections
    });

    // Handle connection errors
    pool.on('error', (err) => {
      console.error('Unexpected error on idle client', err);
    });

    db = drizzle(pool);
  }

  return db;
}

export function closeDatabase(): Promise<void> {
  return new Promise((resolve) => {
    if (pool) {
      pool.end(() => {
        db = null;
        pool = null;
        resolve();
      });
    } else {
      resolve();
    }
  });
}

// Graceful shutdown handling
if (typeof process !== 'undefined') {
  process.on('SIGINT', async () => {
    console.log('Closing database connections...');
    await closeDatabase();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    console.log('Closing database connections...');
    await closeDatabase();
    process.exit(0);
  });
}
