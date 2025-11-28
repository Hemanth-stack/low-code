// Simple agent interface without Mastra dependencies to fix build issues
// This is a minimal fallback implementation

export interface SimpleAgent {
  name: string;
  description?: string;
  generate?: (options: any) => Promise<any>;
  getMemory?: () => Promise<any>;
}

export interface SimpleMemory {
  query: (options: { threadId: string; resourceId: string }) => Promise<{ uiMessages: any[] }>;
  add: (options: { threadId: string; resourceId: string; messages: any[] }) => Promise<void>;
}

// Simple memory implementation
export const memory: SimpleMemory = {
  query: async ({ threadId, resourceId }) => {
    console.log('Simple memory query:', { threadId, resourceId });
    return { uiMessages: [] };
  },
  add: async ({ threadId, resourceId, messages }) => {
    console.log('Simple memory add:', { threadId, resourceId, messages: messages.length });
  }
};

// Simple builder agent implementation
export const builderAgent: SimpleAgent = {
  name: "SimpleBuilderAgent", 
  description: "Simple builder agent without Mastra dependencies",
  generate: async (options: any) => {
    console.log('Simple agent generate:', options);
    return {
      text: "Agent functionality temporarily disabled due to Mastra compatibility issues.",
      messages: []
    };
  },
  getMemory: async () => {
    return memory;
  }
};
