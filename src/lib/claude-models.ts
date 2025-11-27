/**
 * Anthropic Model Validator
 * 
 * This utility validates that the Claude models being used actually exist
 * and provides fallback options if the primary model is unavailable.
 */

// Valid Anthropic Claude models as of November 2025 - UPDATED WITH CURRENT MODELS
const VALID_CLAUDE_MODELS = [
  "claude-sonnet-4-5-20250929", // ✅ Smartest model for complex agents and coding
  "claude-haiku-4-5-20251001",  // ✅ Fastest model with near-frontier intelligence  
  "claude-opus-4-5-20251101",   // ✅ Premium model combining maximum intelligence with practical performance
  "claude-opus-4-1-20250805"    // ✅ Exceptional model for specialized reasoning tasks
];

const RECOMMENDED_MODELS = {
  chat: "claude-sonnet-4-5-20250929",    // ✅ Best for complex conversations and coding
  code: "claude-sonnet-4-5-20250929",    // ✅ Optimized for coding tasks
  assistant: "claude-haiku-4-5-20251001", // ✅ Fast and efficient for simple tasks
  fallback: "claude-haiku-4-5-20251001"   // ✅ Fastest fallback option
};

/**
 * Validate if a Claude model name is valid
 */
export function validateClaudeModel(modelName: string): boolean {
  return VALID_CLAUDE_MODELS.includes(modelName);
}

/**
 * Get a fallback model if the primary one fails
 */
export function getFallbackModel(primaryModel: string): string {
  if (validateClaudeModel(primaryModel)) {
    return primaryModel;
  }
  
  console.warn(`⚠️  Invalid Claude model: ${primaryModel}. Using fallback.`);
  return RECOMMENDED_MODELS.fallback;
}

/**
 * Get the recommended model for a specific use case
 */
export function getRecommendedModel(useCase: 'chat' | 'code' | 'assistant'): string {
  return RECOMMENDED_MODELS[useCase];
}

/**
 * Validate environment variable models on startup
 */
export function validateEnvironmentModels(): void {
  const chatModel = process.env.AI_MODEL_CHAT;
  const codeModel = process.env.AI_MODEL_CODE;
  const assistantModel = process.env.AI_MODEL_ASSISTANT;
  
  if (chatModel && !validateClaudeModel(chatModel)) {
    console.error(`❌ Invalid AI_MODEL_CHAT: ${chatModel}`);
    console.log(`✅ Recommended: ${RECOMMENDED_MODELS.chat}`);
  }
  
  if (codeModel && !validateClaudeModel(codeModel)) {
    console.error(`❌ Invalid AI_MODEL_CODE: ${codeModel}`);
    console.log(`✅ Recommended: ${RECOMMENDED_MODELS.code}`);
  }
  
  if (assistantModel && !validateClaudeModel(assistantModel)) {
    console.error(`❌ Invalid AI_MODEL_ASSISTANT: ${assistantModel}`);
    console.log(`✅ Recommended: ${RECOMMENDED_MODELS.assistant}`);
  }
}

// Auto-validate on import in development
if (process.env.NODE_ENV === 'development') {
  validateEnvironmentModels();
}
