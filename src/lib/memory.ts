/**
 * Enterprise-Grade Memory Management System
 * 
 * Features:
 * - Persistent conversation storage
 * - AI response tracking
 * - Session continuity
 * - Scalable for enterprise workloads
 */

import { Memory } from "@mastra/memory";
import { getPostgresStore, getPgVector } from "./postgres-store";

let memory: Memory | null = null;

// Enhanced memory with enterprise features
export function getEnterpriseMemory(): Memory {
  if (!memory) {
    memory = new Memory({
      options: {
        lastMessages: 100, // ✅ Increased for enterprise conversations
        semanticRecall: false, // ✅ FIXED: Disabled until embedder is configured
        threads: {
          generateTitle: true,
        },
      },
      vector: getPgVector(),
      storage: getPostgresStore(),
      processors: [
        // Add enterprise processors for business logic
        {
          name: "business-context-processor",
          process: async (message: any) => {
            // Add metadata for business context tracking
            return {
              ...message,
              metadata: {
                ...message.metadata,
                businessContext: true,
                timestamp: new Date().toISOString(),
                sessionId: message.threadId,
              }
            };
          }
        }
      ],
    });

    console.log("✅ Enterprise Memory singleton created with persistent storage");
  }

  return memory;
}

// Legacy function for backward compatibility
export function getMemory(): Memory {
  return getEnterpriseMemory();
}

// Enterprise conversation management
export class ConversationManager {
  private static instance: ConversationManager;
  
  static getInstance(): ConversationManager {
    if (!ConversationManager.instance) {
      ConversationManager.instance = new ConversationManager();
    }
    return ConversationManager.instance;
  }

  async saveUserMessage(appId: string, message: any): Promise<void> {
    const memory = getEnterpriseMemory();
    await memory.saveMessages({
      messages: [{
        content: {
          parts: message.parts,
          format: 3,
        },
        role: "user",
        createdAt: new Date(),
        id: message.id,
        threadId: appId,
        type: "text",
        resourceId: appId,
        metadata: {
          messageType: "user",
          appId,
          timestamp: new Date().toISOString(),
        }
      }],
    });
  }

  async saveAIResponse(appId: string, response: any, stepId: string): Promise<void> {
    const memory = getEnterpriseMemory();
    
    // Extract actual AI response content
    const content = Array.isArray(response.messages) 
      ? response.messages.map((msg: any) => msg.content || msg.text || msg).join('\n')
      : response.content || response.text || JSON.stringify(response);

    await memory.saveMessages({
      messages: [{
        content: {
          parts: [{ type: "text", text: content }],
          format: 3,
        },
        role: "assistant",
        createdAt: new Date(),
        id: `ai-${stepId}-${Date.now()}`,
        threadId: appId,
        type: "text", 
        resourceId: appId,
        metadata: {
          messageType: "assistant",
          appId,
          stepId,
          timestamp: new Date().toISOString(),
          toolsUsed: response.toolCalls || [],
        }
      }],
    });
    
    console.log(`💾 Saved AI response for app ${appId}, step ${stepId}`);
  }

  async getConversationHistory(appId: string, limit: number = 50): Promise<any[]> {
    const memory = getEnterpriseMemory();
    try {
      const history = await memory.getMessages({
        threadId: appId,
        limit,
      });
      return history || [];
    } catch (error) {
      console.error("Failed to retrieve conversation history:", error);
      return [];
    }
  }

  async clearConversation(appId: string): Promise<void> {
    const memory = getEnterpriseMemory();
    try {
      // Implementation depends on Mastra's API - this might need adjustment
      await memory.deleteThread(appId);
      console.log(`🗑️ Cleared conversation for app ${appId}`);
    } catch (error) {
      console.error("Failed to clear conversation:", error);
    }
  }
}
