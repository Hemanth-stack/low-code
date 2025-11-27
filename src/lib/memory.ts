/**
 * Mastra Memory Singleton
 * 
 * This module ensures we only create one Memory instance with shared PostgresStore
 * to avoid duplicate database connections.
 */

import { Memory } from "@mastra/memory";
import { getPostgresStore, getPgVector } from "./postgres-store";

let memory: Memory | null = null;

export function getMemory(): Memory {
  if (!memory) {
    memory = new Memory({
      options: {
        lastMessages: 5, // ✅ Reduced from 1000 to 5 to prevent token explosion
        semanticRecall: false,
        threads: {
          generateTitle: true,
        },
      },
      vector: getPgVector(),
      storage: getPostgresStore(),
      processors: [],
    });

    console.log("✅ Memory singleton created");
  }

  return memory;
}
