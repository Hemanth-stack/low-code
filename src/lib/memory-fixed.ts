/**
 * Mastra Memory Singleton - Production Ready
 * 
 * This module provides a simple, working memory configuration without
 * the semantic recall requirement that was causing startup errors.
 */

import { Memory } from "@mastra/memory";
import { getPostgresStore, getPgVector } from "./postgres-store";

let memory: Memory | null = null;

export function getMemory(): Memory {
  if (!memory) {
    memory = new Memory({
      options: {
        lastMessages: 5, // ✅ Keep low for token optimization
        semanticRecall: false, // ✅ FIXED: Disabled to avoid embedder requirement
        threads: {
          generateTitle: true,
        },
      },
      vector: getPgVector(),
      storage: getPostgresStore(),
      processors: [],
    });

    console.log("✅ Memory singleton created (production-ready)");
  }

  return memory;
}

// For backward compatibility
export function getEnterpriseMemory(): Memory {
  return getMemory();
}
