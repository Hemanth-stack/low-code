// Mastra compatibility issues - using fallback implementation
// Original implementation disabled due to zod version conflicts

// import { SYSTEM_MESSAGE } from "@/lib/system-optimized";
// import { anthropic } from "@ai-sdk/anthropic";
// import { Agent } from "@mastra/core/agent";
// import { getMemory } from "@/lib/memory-fixed";
// import { todoTool } from "@/tools/todo-tool";

// export const memory = getMemory();

// export const builderAgent = new Agent({
//   name: "BuilderAgent", 
//   model: anthropic("claude-sonnet-4-5-20250929"),
//   instructions: SYSTEM_MESSAGE,
//   memory,
//   tools: {
//     update_todo_list: todoTool,
//   },
// });

// Fallback implementation
export { memory, builderAgent } from './builder-simple';
