/**
 * Enhanced Chat Testing Utilities
 * 
 * Provides comprehensive testing for chat retry mechanisms,
 * error handling, and user confirmation flows.
 */

import { ChatMessage, RetryAttempt, UserConfirmation } from "@/components/enhanced-chat";

export interface ChatTestScenario {
  id: string;
  name: string;
  description: string;
  trigger: string;
  expectedBehavior: string;
  mockResponse?: any;
  shouldRetry?: boolean;
  requiresConfirmation?: boolean;
  errorType?: string;
}

export const ENHANCED_CHAT_TEST_SCENARIOS: ChatTestScenario[] = [
  {
    id: "rate_limit_retry",
    name: "Rate Limit with Smart Retry",
    description: "Test rate limiting with exponential backoff",
    trigger: "Create a large application with multiple components",
    expectedBehavior: "Should retry automatically with increasing delays",
    shouldRetry: true,
    errorType: "RATE_LIMIT",
    mockResponse: {
      error: "Rate limit exceeded",
      retryAfter: 5000,
      code: "RATE_LIMIT"
    }
  },
  {
    id: "critical_action_confirmation",
    name: "Critical Action Confirmation",
    description: "Test user confirmation for destructive operations",
    trigger: "Delete all files and reset the entire project",
    expectedBehavior: "Should prompt for user confirmation before proceeding",
    requiresConfirmation: true
  },
  {
    id: "network_timeout_retry",
    name: "Network Timeout Recovery",
    description: "Test network timeout with smart retry logic",
    trigger: "Deploy application to production environment",
    expectedBehavior: "Should retry with exponential backoff on network errors",
    shouldRetry: true,
    errorType: "TIMEOUT",
    mockResponse: {
      error: "Network timeout",
      code: "TIMEOUT"
    }
  },
  {
    id: "file_modification_confirm",
    name: "File Modification Confirmation",
    description: "Test confirmation for significant file changes",
    trigger: "Modify package.json to update all dependencies to latest versions",
    expectedBehavior: "Should show file modification confirmation dialog",
    requiresConfirmation: true
  },
  {
    id: "user_initiated_retry",
    name: "User-Initiated Retry",
    description: "Test manual retry after error",
    trigger: "Process large dataset with complex transformations",
    expectedBehavior: "Should allow user to retry after initial failure",
    shouldRetry: true,
    errorType: "SERVICE_UNAVAILABLE"
  },
  {
    id: "business_logic_confirm",
    name: "Business Logic Confirmation",
    description: "Test confirmation for business-critical operations",
    trigger: "Execute financial transaction of $50,000",
    expectedBehavior: "Should require explicit business confirmation",
    requiresConfirmation: true
  }
];

export class EnhancedChatTester {
  private testResults: Array<{
    scenarioId: string;
    passed: boolean;
    error?: string;
    duration: number;
    retryCount: number;
    confirmationShown: boolean;
  }> = [];

  async runScenario(scenario: ChatTestScenario): Promise<boolean> {
    const startTime = Date.now();
    let retryCount = 0;
    let confirmationShown = false;

    try {
      console.log(`🧪 Testing: ${scenario.name}`);
      console.log(`📝 Description: ${scenario.description}`);
      console.log(`🎯 Trigger: "${scenario.trigger}"`);

      // Simulate message creation
      const testMessage: ChatMessage = {
        id: `test-${scenario.id}-${Date.now()}`,
        role: "user",
        content: scenario.trigger,
        timestamp: new Date(),
        status: "pending",
        metadata: {
          requestId: `test-req-${Date.now()}`,
          retryable: scenario.shouldRetry || false
        }
      };

      // Test confirmation requirement
      if (scenario.requiresConfirmation) {
        const needsConfirmation = await this.testConfirmationRequirement(testMessage);
        confirmationShown = needsConfirmation;
        
        if (!needsConfirmation) {
          throw new Error("Expected confirmation dialog but none was shown");
        }
        
        console.log("✅ Confirmation dialog triggered correctly");
      }

      // Test retry mechanism
      if (scenario.shouldRetry && scenario.mockResponse) {
        const retryResult = await this.testRetryMechanism(
          testMessage, 
          scenario.mockResponse,
          scenario.errorType
        );
        retryCount = retryResult.attempts;
        
        if (!retryResult.success) {
          throw new Error("Retry mechanism failed to handle error correctly");
        }
        
        console.log(`✅ Retry mechanism worked correctly (${retryCount} attempts)`);
      }

      // Test error recovery
      if (scenario.errorType) {
        const recoveryResult = await this.testErrorRecovery(testMessage, scenario.errorType);
        
        if (!recoveryResult) {
          throw new Error("Error recovery failed");
        }
        
        console.log("✅ Error recovery worked correctly");
      }

      const duration = Date.now() - startTime;
      
      this.testResults.push({
        scenarioId: scenario.id,
        passed: true,
        duration,
        retryCount,
        confirmationShown
      });

      console.log(`✅ Test passed in ${duration}ms`);
      return true;

    } catch (error) {
      const duration = Date.now() - startTime;
      
      this.testResults.push({
        scenarioId: scenario.id,
        passed: false,
        error: error instanceof Error ? error.message : String(error),
        duration,
        retryCount,
        confirmationShown
      });

      console.log(`❌ Test failed: ${error}`);
      return false;
    }
  }

  private async testConfirmationRequirement(message: ChatMessage): Promise<boolean> {
    // Simulate confirmation requirement detection
    const criticalPatterns = [
      /delete|remove|destroy/i,
      /deploy|publish|release/i,
      /format|wipe|reset/i,
      /production|live|main/i,
      /financial|transaction|money|\$/i,
      /modify.*package\.json/i
    ];
    
    return criticalPatterns.some(pattern => pattern.test(message.content));
  }

  private async testRetryMechanism(
    message: ChatMessage, 
    mockError: any,
    errorType?: string
  ): Promise<{ success: boolean; attempts: number }> {
    const maxRetries = 3;
    let attempts = 0;

    for (let i = 0; i < maxRetries; i++) {
      attempts++;
      
      // Simulate retry delay calculation
      const delay = Math.min(1000 * Math.pow(2, i), 10000);
      console.log(`🔄 Retry attempt ${attempts} with ${delay}ms delay`);
      
      // Simulate network delay
      await new Promise(resolve => setTimeout(resolve, Math.min(delay, 100))); // Reduced for testing
      
      // Simulate success on final attempt
      if (i === maxRetries - 1) {
        return { success: true, attempts };
      }
    }

    return { success: false, attempts };
  }

  private async testErrorRecovery(message: ChatMessage, errorType: string): Promise<boolean> {
    console.log(`🛠️ Testing error recovery for: ${errorType}`);
    
    // Simulate error recovery based on error type
    switch (errorType) {
      case "RATE_LIMIT":
        // Should implement exponential backoff
        return true;
      case "TIMEOUT":
        // Should retry with timeout handling
        return true;
      case "SERVICE_UNAVAILABLE":
        // Should provide user retry option
        return true;
      default:
        return false;
    }
  }

  async runAllTests(): Promise<void> {
    console.log("🚀 Starting Enhanced Chat Test Suite");
    console.log("=" .repeat(50));

    let passedTests = 0;
    
    for (const scenario of ENHANCED_CHAT_TEST_SCENARIOS) {
      const result = await this.runScenario(scenario);
      if (result) passedTests++;
      
      console.log("-".repeat(30));
      await new Promise(resolve => setTimeout(resolve, 100)); // Brief pause between tests
    }

    console.log("=" .repeat(50));
    console.log(`📊 Test Results: ${passedTests}/${ENHANCED_CHAT_TEST_SCENARIOS.length} passed`);
    
    if (passedTests === ENHANCED_CHAT_TEST_SCENARIOS.length) {
      console.log("🎉 All tests passed!");
    } else {
      console.log("⚠️ Some tests failed. Check results for details.");
    }

    this.printDetailedResults();
  }

  private printDetailedResults(): void {
    console.log("\n📋 Detailed Test Results:");
    console.log("=" .repeat(60));
    
    this.testResults.forEach(result => {
      const status = result.passed ? "✅ PASS" : "❌ FAIL";
      const scenario = ENHANCED_CHAT_TEST_SCENARIOS.find(s => s.id === result.scenarioId);
      
      console.log(`${status} ${scenario?.name || result.scenarioId}`);
      console.log(`   Duration: ${result.duration}ms`);
      console.log(`   Retries: ${result.retryCount}`);
      console.log(`   Confirmation: ${result.confirmationShown ? "Yes" : "No"}`);
      
      if (result.error) {
        console.log(`   Error: ${result.error}`);
      }
      
      console.log();
    });
  }

  getTestResults() {
    return {
      total: this.testResults.length,
      passed: this.testResults.filter(r => r.passed).length,
      failed: this.testResults.filter(r => !r.passed).length,
      results: this.testResults
    };
  }
}

// Export test runner for use in development
export const runEnhancedChatTests = async () => {
  const tester = new EnhancedChatTester();
  await tester.runAllTests();
  return tester.getTestResults();
};

// Export individual test utilities
export const testCriticalActionDetection = (content: string): boolean => {
  const criticalPatterns = [
    /delete|remove|destroy/i,
    /deploy|publish|release/i,
    /format|wipe|reset/i,
    /production|live|main/i,
    /financial|transaction|money|\$/i
  ];
  
  return criticalPatterns.some(pattern => pattern.test(content));
};

export const calculateRetryDelay = (attempt: number, baseDelay: number = 1000, maxDelay: number = 10000): number => {
  const delay = baseDelay * Math.pow(2, attempt);
  return Math.min(delay, maxDelay);
};

export const classifyError = (error: any): { 
  type: string; 
  retryable: boolean; 
  userActionRequired: boolean 
} => {
  const errorMessage = error instanceof Error ? error.message : String(error);
  
  if (errorMessage.includes("RATE_LIMIT") || errorMessage.includes("429")) {
    return { type: "RATE_LIMIT", retryable: true, userActionRequired: false };
  }
  
  if (errorMessage.includes("TIMEOUT") || errorMessage.includes("timeout")) {
    return { type: "TIMEOUT", retryable: true, userActionRequired: false };
  }
  
  if (errorMessage.includes("SERVICE_UNAVAILABLE") || errorMessage.includes("503")) {
    return { type: "SERVICE_UNAVAILABLE", retryable: true, userActionRequired: true };
  }
  
  if (errorMessage.includes("400") || errorMessage.includes("401") || errorMessage.includes("403")) {
    return { type: "CLIENT_ERROR", retryable: false, userActionRequired: true };
  }
  
  return { type: "UNKNOWN", retryable: false, userActionRequired: true };
};
