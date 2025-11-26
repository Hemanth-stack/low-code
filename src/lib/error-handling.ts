/**
 * Rate Limiting and Error Handling for AI Services
 * 
 * Provides retry logic, rate limiting, and proper error handling for AI API calls.
 */

interface RetryOptions {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  retryIf?: (error: any) => boolean;
}

const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 30000, // 30 seconds
  retryIf: (error: any) => {
    // Retry on rate limit errors, network errors, or temporary server errors
    return (
      error?.statusCode === 429 || // Rate limit
      error?.statusCode === 502 || // Bad gateway
      error?.statusCode === 503 || // Service unavailable
      error?.statusCode === 504 || // Gateway timeout
      error?.code === 'ECONNRESET' ||
      error?.code === 'ENOTFOUND' ||
      error?.code === 'ETIMEDOUT'
    );
  },
};

// Track API call timestamps for rate limiting
const apiCallHistory: number[] = [];
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const MAX_CALLS_PER_MINUTE = 50; // Conservative limit

function isRateLimited(): boolean {
  const now = Date.now();
  
  // Remove calls older than the window
  while (apiCallHistory.length > 0 && apiCallHistory[0] < now - RATE_LIMIT_WINDOW) {
    apiCallHistory.shift();
  }
  
  return apiCallHistory.length >= MAX_CALLS_PER_MINUTE;
}

function recordApiCall(): void {
  apiCallHistory.push(Date.now());
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  const opts = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: any;

  // Check rate limiting before attempting
  if (isRateLimited()) {
    console.warn('Rate limit exceeded, waiting 60 seconds...');
    await sleep(60000);
  }

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      recordApiCall();
      const result = await fn();
      
      // If we succeed after retries, log it
      if (attempt > 0) {
        console.log(`Success after ${attempt} retries`);
      }
      
      return result;
    } catch (error) {
      lastError = error;
      
      // Log the error
      console.error(`Attempt ${attempt + 1} failed:`, {
        message: (error as any)?.message,
        statusCode: (error as any)?.statusCode,
        isRetryable: opts.retryIf?.(error),
      });

      // Check if we should retry
      if (
        attempt < opts.maxRetries && 
        opts.retryIf && 
        opts.retryIf(error)
      ) {
        // Calculate delay with exponential backoff
        const delay = Math.min(
          opts.baseDelay * Math.pow(2, attempt),
          opts.maxDelay
        );
        
        // Add jitter to prevent thundering herd
        const jitter = Math.random() * 0.1 * delay;
        const totalDelay = delay + jitter;
        
        console.log(`Retrying in ${Math.round(totalDelay)}ms...`);
        await sleep(totalDelay);
      } else {
        break;
      }
    }
  }

  // All retries exhausted, throw the last error
  throw lastError;
}

export function handleUnhandledRejection(error: unknown): void {
  const errorObj = error as any;
  console.error('Unhandled promise rejection:', {
    message: errorObj?.message,
    statusCode: errorObj?.statusCode,
    stack: errorObj?.stack,
  });

  // Don't crash the process for rate limit errors
  if (errorObj?.statusCode === 429) {
    console.warn('Rate limit error handled gracefully');
    return;
  }

  // For other errors, you might want to implement additional handling
  // such as reporting to error tracking services
}

// Set up global unhandled rejection handler
if (typeof process !== 'undefined') {
  process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    handleUnhandledRejection(reason);
  });
}
