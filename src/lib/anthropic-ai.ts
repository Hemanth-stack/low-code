import { UIMessage } from "ai";
import { Anthropic } from "@anthropic-ai/sdk";
import { anthropic as anthropicAI } from "@ai-sdk/anthropic";
import { streamText } from "ai";
import { withRetry } from "@/lib/error-handling";

export interface AIStreamOptions {
  threadId: string;
  resourceId: string;
  maxSteps?: number;
  maxRetries?: number;
  maxOutputTokens?: number;
  onChunk?: () => void;
  onStepFinish?: (step: { response: { messages: unknown[] } }) => void;
  onError?: (error: { error: unknown }) => void;
  onFinish?: () => void;
  abortSignal?: AbortSignal;
}

export interface AIResponse {
  stream: {
    toUIMessageStreamResponse: () => {
      body?: ReadableStream<Uint8Array> | null;
    };
  };
}

// Initialize raw Anthropic client for direct API calls
const anthropicClient = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

export class AnthropicAIService {
  /**
   * Enhanced AI Service using Anthropic Claude as primary provider
   * 
   * This service is optimized to work with your Anthropic subscription
   * while maintaining local deployment capabilities.
   */

  static async streamWithAnthropic(
    messages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
    options: Partial<AIStreamOptions> = {}
  ): Promise<AIResponse> {
    const modelName = process.env.AI_MODEL_CHAT || "claude-sonnet-4-5-20250929";
    
    return withRetry(async () => {
      const stream = await streamText({
        model: anthropicAI(modelName),
        messages,
        temperature: 0.7,
      });

      return {
        stream: {
          toUIMessageStreamResponse: () => ({
            body: stream.toTextStreamResponse().body,
          }),
        },
      };
    }, {
      maxRetries: 3,
      baseDelay: 2000, // 2 second delay for rate limits
      maxDelay: 60000, // Max 60 seconds
    });
  }

  static async generateWithAnthropic(
    prompt: string,
    options: {
      model?: string;
      maxTokens?: number;
      temperature?: number;
    } = {}
  ): Promise<string> {
    const {
      model = process.env.AI_MODEL_ASSISTANT || "claude-haiku-4-5-20251001",
      maxTokens = 4096,
      temperature = 0.7,
    } = options;

    try {
      const response = await anthropicClient.messages.create({
        model,
        max_tokens: maxTokens,
        temperature,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      });

      const content = response.content[0];
      if (content.type === "text") {
        return content.text;
      }
      throw new Error("Unexpected response format from Anthropic");
    } catch (error) {
      console.error("Anthropic generation error:", error);
      throw error;
    }
  }

  // 🚀 OPTIMIZATION: Add rate limiting to this service too
  static async generateWithAnthropicRetry(
    prompt: string,
    options: {
      model?: string;
      maxTokens?: number;
      temperature?: number;
    } = {}
  ): Promise<string> {
    const {
      model = process.env.AI_MODEL_ASSISTANT || "claude-haiku-4-5-20251001",
      maxTokens = 4096,
      temperature = 0.7,
    } = options;

    return withRetry(async () => {
      const response = await anthropicClient.messages.create({
        model,
        max_tokens: maxTokens,
        temperature,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      });

      const content = response.content[0];
      if (content.type === "text") {
        return content.text;
      }
      throw new Error("Unexpected response format from Anthropic");
    }, {
      maxRetries: 3,
      baseDelay: 1000,
      maxDelay: 60000,
    });
  }

  /**
   * Main method for AI interactions using Anthropic
   */
  static async sendMessage(
    message: string,
    context: {
      appId: string;
      threadId?: string;
      systemPrompt?: string;
      previousMessages?: Array<{ role: "user" | "assistant"; content: string }>;
    },
    options: Partial<AIStreamOptions> = {}
  ): Promise<AIResponse> {
    const {
      appId,
      threadId = `thread_${Date.now()}`,
      systemPrompt = "You are an expert software developer assistant. Help create and edit code with precision and clarity.",
      previousMessages = [],
    } = context;

    // 🚀 OPTIMIZATION: Limit previous messages to prevent token explosion
    const recentMessages = previousMessages.slice(-5); // Only keep last 5 messages
    
    const messages = [
      { role: "system" as const, content: systemPrompt },
      ...recentMessages, // 🚀 Use limited messages instead of all
      { role: "user" as const, content: message },
    ];

    try {
      return await this.streamWithAnthropic(messages, {
        ...options,
        threadId,
        resourceId: appId,
      });
    } catch (error) {
      console.error("AI Service error:", error);
      if (options.onError) {
        options.onError({ error });
      }
      throw error;
    }
  }

  /**
   * Direct Anthropic API call for non-streaming responses
   */
  static async directCall(
    messages: Array<{ role: string; content: string }>,
    options: {
      model?: string;
      maxTokens?: number;
      temperature?: number;
    } = {}
  ): Promise<string> {
    const prompt = messages
      .map((msg) => `${msg.role}: ${msg.content}`)
      .join("\n\n");
    
    return this.generateWithAnthropicRetry(prompt, options);
  }
}

// Export utilities for easy access
export { anthropicAI as anthropic, anthropicClient };
export default AnthropicAIService;
