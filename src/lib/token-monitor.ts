/**
 * Token Usage Monitor & Rate Limit Manager
 * 
 * This utility helps track and manage Anthropic API token usage
 * to prevent rate limit errors before they happen.
 */

interface TokenUsage {
  timestamp: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

class TokenUsageTracker {
  private usage: TokenUsage[] = [];
  private readonly RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
  private readonly INPUT_TOKEN_LIMIT = 40000; // Your current limit
  private readonly SAFETY_BUFFER = 5000; // Leave 5k tokens buffer

  /**
   * Check if a request with estimated tokens would exceed rate limits
   */
  canMakeRequest(estimatedInputTokens: number): boolean {
    const now = Date.now();
    const recentUsage = this.usage.filter(
      u => now - u.timestamp < this.RATE_LIMIT_WINDOW
    );
    
    const totalRecentInputTokens = recentUsage.reduce(
      (sum, u) => sum + u.inputTokens, 0
    );
    
    const wouldExceed = (totalRecentInputTokens + estimatedInputTokens) > 
                       (this.INPUT_TOKEN_LIMIT - this.SAFETY_BUFFER);
                       
    if (wouldExceed) {
      console.warn(`🚨 Would exceed rate limit. Recent: ${totalRecentInputTokens}, Requested: ${estimatedInputTokens}, Limit: ${this.INPUT_TOKEN_LIMIT}`);
    }
    
    return !wouldExceed;
  }

  /**
   * Record actual token usage from a completed request
   */
  recordUsage(inputTokens: number, outputTokens: number = 0): void {
    this.usage.push({
      timestamp: Date.now(),
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens
    });
    
    // Clean old entries
    this.cleanup();
  }

  /**
   * Get time until rate limit resets (when you can make requests again)
   */
  getTimeUntilReset(): number {
    const now = Date.now();
    const oldestRelevant = this.usage.find(
      u => now - u.timestamp < this.RATE_LIMIT_WINDOW
    );
    
    if (!oldestRelevant) return 0;
    
    return this.RATE_LIMIT_WINDOW - (now - oldestRelevant.timestamp);
  }

  /**
   * Get current usage statistics
   */
  getCurrentUsage() {
    const now = Date.now();
    const recentUsage = this.usage.filter(
      u => now - u.timestamp < this.RATE_LIMIT_WINDOW
    );
    
    const totalInput = recentUsage.reduce((sum, u) => sum + u.inputTokens, 0);
    const totalOutput = recentUsage.reduce((sum, u) => sum + u.outputTokens, 0);
    
    return {
      inputTokensUsed: totalInput,
      outputTokensUsed: totalOutput,
      inputTokensRemaining: this.INPUT_TOKEN_LIMIT - totalInput,
      utilizationPercent: (totalInput / this.INPUT_TOKEN_LIMIT) * 100,
      requestsInWindow: recentUsage.length
    };
  }

  private cleanup(): void {
    const now = Date.now();
    this.usage = this.usage.filter(
      u => now - u.timestamp < this.RATE_LIMIT_WINDOW
    );
  }

  /**
   * Wait if necessary before making a request
   */
  async waitIfNeeded(estimatedTokens: number): Promise<void> {
    if (!this.canMakeRequest(estimatedTokens)) {
      const waitTime = this.getTimeUntilReset();
      if (waitTime > 0) {
        console.log(`⏳ Waiting ${Math.ceil(waitTime/1000)}s for rate limit reset...`);
        await new Promise(resolve => setTimeout(resolve, waitTime + 1000));
      }
    }
  }
}

// Global singleton
export const tokenTracker = new TokenUsageTracker();

// Utility functions for token estimation
export function estimateTokens(text: string): number {
  // Rough estimation: ~4 characters per token
  return Math.ceil(text.length / 4);
}

export function estimatePromptTokens(
  systemPrompt: string,
  messages: Array<{content: string}>,
  toolDefinitions: any[] = []
): number {
  let total = estimateTokens(systemPrompt);
  
  messages.forEach(msg => {
    total += estimateTokens(msg.content);
  });
  
  // Tools add ~100-500 tokens each depending on complexity
  total += toolDefinitions.length * 200;
  
  return total;
}
