import { SYSTEM_MESSAGE } from "@/lib/system-optimized";
import { anthropic } from "@ai-sdk/anthropic";
import { Agent } from "@mastra/core/agent";
import { getMemory } from "@/lib/memory-fixed"; // ✅ Use working memory
import { todoTool } from "@/tools/todo-tool";

export const memory = getMemory();

export const builderAgent = new Agent({
  name: "BuilderAgent",
  model: anthropic("claude-sonnet-4-5-20250929"), // ✅ Smartest model for complex agents and coding
  instructions: SYSTEM_MESSAGE,
  memory,
  tools: {
    update_todo_list: todoTool,
  },
});
