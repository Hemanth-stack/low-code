/**
 * Enhanced Enterprise Chat with Retry Logic and Error Handling
 * 
 * Features:
 * - Intelligent retry mechanisms for failed requests
 * - User confirmation flows for critical operations
 * - Error recovery and graceful degradation
 * - Request/response validation
 * - Real-time status indicators
 */

"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { 
  AlertCircle,
  CheckCircle,
  Clock,
  RefreshCw,
  Send,
  X,
  AlertTriangle,
  Info,
  Loader2,
  MessageSquare,
  Settings,
  History,
  FileText,
  Activity,
  Zap,
  Shield,
  RotateCcw,
  Copy,
  ThumbsUp,
  ThumbsDown,
  Edit3,
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp
} from "lucide-react";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system" | "error";
  content: string;
  timestamp: Date;
  status?: "pending" | "success" | "error" | "retrying" | "cancelled";
  retryCount?: number;
  error?: {
    message: string;
    code?: string;
    recoverable?: boolean;
    retryAfter?: number;
  };
  metadata?: {
    stepId?: string;
    toolsUsed?: string[];
    fileChanges?: string[];
    businessContext?: any;
    requestId?: string;
    userConfirmed?: boolean;
    retryable?: boolean;
  };
}

export interface UserConfirmation {
  id: string;
  type: "file_changes" | "business_logic" | "error_recovery" | "critical_action";
  title: string;
  message: string;
  details: Array<{
    label: string;
    value: string;
    critical?: boolean;
  }>;
  actions: Array<{
    id: string;
    label: string;
    type: "confirm" | "cancel" | "modify";
    variant?: "default" | "destructive" | "secondary";
  }>;
  onConfirm: (actionId: string) => void;
  onCancel: () => void;
  autoConfirm?: boolean;
  timeout?: number;
}

export interface RetryAttempt {
  id: string;
  messageId: string;
  attempt: number;
  timestamp: Date;
  error?: string;
  delay: number;
  userInitiated: boolean;
}

interface SmartRetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  exponentialBackoff: boolean;
  retryOnCodes: string[];
  smartRetryEnabled: boolean;
  userConfirmationRequired: boolean;
}

interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  exponentialBackoff: boolean;
}

interface ErrorPrompt {
  id: string;
  message: string;
  error: any;
  originalMessage: ChatMessage;
  suggestedActions: Array<{
    label: string;
    action: string;
    description: string;
  }>;
  showConfirmation: boolean;
}

interface EnterpriseMetrics {
  messagesProcessed: number;
  filesModified: number;
  businessLogicExecutions: number;
  sessionDuration: number;
  lastActivity: Date;
  errorCount: number;
  retryCount: number;
  successRate: number;
}

export function EnhancedEnterpriseChat({ appId }: { appId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [currentError, setCurrentError] = useState<ErrorPrompt | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<UserConfirmation | null>(null);
  const [retryAttempts, setRetryAttempts] = useState<RetryAttempt[]>([]);
  const [showRetryHistory, setShowRetryHistory] = useState(false);
  const [smartRetryEnabled, setSmartRetryEnabled] = useState(true);
  
  const [retryConfig] = useState<SmartRetryConfig>({
    maxRetries: 3,
    baseDelay: 1000,
    maxDelay: 10000,
    exponentialBackoff: true,
    retryOnCodes: ['RATE_LIMIT', 'TIMEOUT', 'NETWORK_ERROR', 'SERVICE_UNAVAILABLE'],
    smartRetryEnabled: true,
    userConfirmationRequired: true,
  });
  
  const [metrics, setMetrics] = useState<EnterpriseMetrics>({
    messagesProcessed: 0,
    filesModified: 0,
    businessLogicExecutions: 0,
    sessionDuration: 0,
    lastActivity: new Date(),
    errorCount: 0,
    retryCount: 0,
    successRate: 100,
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sessionStartTime = useRef<Date>(new Date());
  const abortControllerRef = useRef<AbortController | null>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Initialize session and update metrics
  useEffect(() => {
    initializeSession();
    const interval = setInterval(updateMetrics, 5000);
    return () => {
      clearInterval(interval);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [appId]);

  const initializeSession = async () => {
    try {
      setSessionActive(true);
      sessionStartTime.current = new Date();
      
      // Load conversation history with retry
      await retryOperation(async () => {
        const response = await fetch(`/api/chat/${appId}/history`);
        if (!response.ok) {
          throw new Error(`Failed to load history: ${response.statusText}`);
        }
        
        const history = await response.json();
        if (history.success) {
          setMessages(history.messages || []);
          setMetrics(prev => ({
            ...prev,
            messagesProcessed: history.messages?.length || 0,
          }));
        }
      }, "Loading conversation history");
      
      console.log("🚀 Enhanced enterprise chat session initialized");
    } catch (error) {
      handleError(error as Error, null, "Failed to initialize chat session");
    }
  };

  const updateMetrics = useCallback(() => {
    setMetrics(prev => {
      const duration = Math.floor((Date.now() - sessionStartTime.current.getTime()) / 1000);
      const totalOperations = prev.messagesProcessed + prev.retryCount;
      const successRate = totalOperations > 0 
        ? ((totalOperations - prev.errorCount) / totalOperations) * 100 
        : 100;

      return {
        ...prev,
        sessionDuration: duration,
        lastActivity: new Date(),
        successRate: Math.round(successRate),
      };
    });
  }, []);

  const retryOperation = async <T,>(
    operation: () => Promise<T>,
    operationName: string,
    retryCount: number = 0
  ): Promise<T> => {
    try {
      return await operation();
    } catch (error) {
      if (retryCount >= retryConfig.maxRetries) {
        throw error;
      }

      const delay = retryConfig.exponentialBackoff
        ? Math.min(
            retryConfig.baseDelay * Math.pow(2, retryCount),
            retryConfig.maxDelay
          )
        : retryConfig.baseDelay;

      console.log(`🔄 Retrying ${operationName} in ${delay}ms (attempt ${retryCount + 1}/${retryConfig.maxRetries})`);

      setMetrics(prev => ({ ...prev, retryCount: prev.retryCount + 1 }));

      await new Promise(resolve => setTimeout(resolve, delay));
      return retryOperation(operation, operationName, retryCount + 1);
    }
  };

  const handleError = (
    error: Error,
    originalMessage: ChatMessage | null,
    context: string
  ) => {
    console.error(`❌ ${context}:`, error);
    
    setMetrics(prev => ({ ...prev, errorCount: prev.errorCount + 1 }));

    // Determine if error is recoverable
    const isRecoverable = !error.message.includes("401") && 
                         !error.message.includes("403") &&
                         !error.message.includes("Invalid API key");

    const errorPrompt: ErrorPrompt = {
      id: `error-${Date.now()}`,
      message: error.message,
      error,
      originalMessage: originalMessage || {
        id: `fallback-${Date.now()}`,
        role: "system",
        content: context,
        timestamp: new Date(),
      },
      suggestedActions: isRecoverable ? [
        {
          label: "Retry Request",
          action: "retry",
          description: "Attempt to send the message again"
        },
        {
          label: "Modify Message",
          action: "modify",
          description: "Edit your message and try again"
        },
        {
          label: "Skip and Continue",
          action: "skip",
          description: "Continue without processing this message"
        }
      ] : [
        {
          label: "Check Configuration",
          action: "config",
          description: "Verify API keys and settings"
        },
        {
          label: "Skip and Continue",
          action: "skip",
          description: "Continue with current session"
        }
      ],
      showConfirmation: true,
    };

    setCurrentError(errorPrompt);

    // Add error message to chat
    const errorMessage: ChatMessage = {
      id: `error-${Date.now()}`,
      role: "error",
      content: `Error: ${error.message}`,
      timestamp: new Date(),
      status: "error",
      error: {
        message: error.message,
        recoverable: isRecoverable,
      },
    };

    setMessages(prev => [...prev, errorMessage]);
  };

  const handleErrorAction = async (action: string) => {
    if (!currentError) return;

    switch (action) {
      case "retry":
        setCurrentError(null);
        if (currentError.originalMessage.role === "user") {
          await sendMessageWithRetry(currentError.originalMessage);
        }
        break;

      case "modify":
        setCurrentError(null);
        setInput(currentError.originalMessage.content);
        break;

      case "skip":
        setCurrentError(null);
        break;

      case "config":
        setCurrentError(null);
        // Open configuration dialog (implement as needed)
        console.log("🔧 Opening configuration...");
        break;

      default:
        setCurrentError(null);
    }
  };

  const validateInput = (input: string): { valid: boolean; message?: string } => {
    if (!input.trim()) {
      return { valid: false, message: "Message cannot be empty" };
    }

    if (input.length > 10000) {
      return { valid: false, message: "Message too long (max 10,000 characters)" };
    }

    // Check for potentially harmful content
    const harmfulPatterns = [
      /rm\s+-rf\s+\//,
      /sudo\s+rm/,
      /delete\s+from/i,
      /drop\s+table/i,
    ];

    for (const pattern of harmfulPatterns) {
      if (pattern.test(input)) {
        return { 
          valid: false, 
          message: "Message contains potentially harmful commands. Please review and confirm." 
        };
      }
    }

    return { valid: true };
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    // Validate input
    const validation = validateInput(input);
    if (!validation.valid) {
      handleError(
        new Error(validation.message!),
        null,
        "Input validation failed"
      );
      return;
    }

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: input.trim(),
      timestamp: new Date(),
      status: "pending",
      metadata: {
        requestId: `req-${Date.now()}`,
      },
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    
    await sendMessageWithRetry(userMessage);
  };

  const sendMessageWithRetry = async (userMessage: ChatMessage) => {
    setIsLoading(true);

    try {
      // Check if user confirmation is required for critical operations
      if (await requiresUserConfirmation(userMessage)) {
        await requestUserConfirmation({
          id: `confirm-${Date.now()}`,
          type: "critical_action",
          title: "Confirm Action",
          message: "This operation may make significant changes. Do you want to proceed?",
          details: [
            { label: "Message", value: userMessage.content },
            { label: "Timestamp", value: userMessage.timestamp.toISOString() }
          ],
          actions: [
            { id: "confirm", label: "Proceed", type: "confirm" },
            { id: "cancel", label: "Cancel", type: "cancel", variant: "destructive" }
          ],
          onConfirm: (actionId) => {
            if (actionId === "confirm") {
              executeMessageSending(userMessage);
            } else {
              cancelMessage(userMessage);
            }
            setPendingConfirmation(null);
          },
          onCancel: () => {
            cancelMessage(userMessage);
            setPendingConfirmation(null);
          }
        });
        return;
      }

      await executeMessageSending(userMessage);

    } catch (error) {
      await handleMessageError(error, userMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const executeMessageSending = async (userMessage: ChatMessage) => {
    // Update message status to pending
    setMessages(prev => prev.map(msg => 
      msg.id === userMessage.id 
        ? { ...msg, status: "pending" as const }
        : msg
    ));

    await smartRetryOperation(async () => {
      // Create new abort controller for this request
      abortControllerRef.current = new AbortController();

      const response = await fetch(`/api/chat`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "X-App-Id": appId,
        },
        body: JSON.stringify({ 
          messages: [userMessage],
          metadata: {
            retryCount: userMessage.retryCount || 0,
            sessionId: appId,
            smartRetryEnabled: smartRetryEnabled,
          }
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorCode = response.status === 429 ? 'RATE_LIMIT' : 
                         response.status >= 500 ? 'SERVICE_UNAVAILABLE' : 'HTTP_ERROR';
        throw new Error(`${errorCode}: HTTP ${response.status}: ${response.statusText}`);
      }

      // Update user message status to success
      setMessages(prev => prev.map(msg => 
        msg.id === userMessage.id 
          ? { ...msg, status: "success" as const }
          : msg
      ));

      // Handle streaming response
      await handleStreamingResponse(response, userMessage);

      setMetrics(prev => ({ 
        ...prev, 
        messagesProcessed: prev.messagesProcessed + 1 
      }));

    }, userMessage, `Sending message: "${userMessage.content.slice(0, 50)}..."`);
  };

  // Helper functions for enhanced retry and confirmation
  const requiresUserConfirmation = async (message: ChatMessage): Promise<boolean> => {
    if (!retryConfig.userConfirmationRequired) return false;
    
    // Check if message contains critical operations
    const criticalPatterns = [
      /delete|remove|destroy/i,
      /deploy|publish|release/i,
      /format|wipe|reset/i,
      /production|live|main/i
    ];
    
    return criticalPatterns.some(pattern => pattern.test(message.content));
  };

  const requestUserConfirmation = async (confirmation: UserConfirmation): Promise<void> => {
    return new Promise((resolve) => {
      setPendingConfirmation({
        ...confirmation,
        onConfirm: (actionId: string) => {
          confirmation.onConfirm(actionId);
          resolve();
        },
        onCancel: () => {
          confirmation.onCancel();
          resolve();
        }
      });
    });
  };

  const cancelMessage = (message: ChatMessage) => {
    setMessages(prev => prev.map(msg => 
      msg.id === message.id 
        ? { ...msg, status: "cancelled" as const }
        : msg
    ));
  };

  const handleMessageError = async (error: any, userMessage: ChatMessage) => {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    const isRetryable = retryConfig.retryOnCodes.some(code => errorMessage.includes(code));
    
    setMessages(prev => prev.map(msg => 
      msg.id === userMessage.id 
        ? { 
            ...msg, 
            status: "error" as const,
            error: {
              message: errorMessage,
              recoverable: isRetryable,
              retryAfter: error.retryAfter,
            },
            metadata: {
              ...msg.metadata,
              retryable: isRetryable
            }
          }
        : msg
    ));

    setMetrics(prev => ({ 
      ...prev, 
      errorCount: prev.errorCount + 1,
      successRate: Math.round(((prev.messagesProcessed - prev.errorCount) / Math.max(prev.messagesProcessed, 1)) * 100)
    }));

    if (isRetryable && smartRetryEnabled) {
      await requestRetryConfirmation(userMessage, error);
    }
  };

  const smartRetryOperation = async (
    operation: () => Promise<void>,
    message: ChatMessage,
    description: string
  ) => {
    const maxRetries = retryConfig.maxRetries;
    let lastError: any;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Update message status to retrying if not first attempt
        if (attempt > 1) {
          setMessages(prev => prev.map(msg => 
            msg.id === message.id 
              ? { ...msg, status: "retrying" as const, retryCount: attempt - 1 }
              : msg
          ));
          
          // Record retry attempt
          const retryAttempt: RetryAttempt = {
            id: `retry-${Date.now()}-${attempt}`,
            messageId: message.id,
            attempt,
            timestamp: new Date(),
            delay: calculateRetryDelay(attempt - 1),
            userInitiated: false
          };
          
          setRetryAttempts(prev => [...prev, retryAttempt]);
          setMetrics(prev => ({ ...prev, retryCount: prev.retryCount + 1 }));
          
          // Wait for calculated delay
          await new Promise(resolve => setTimeout(resolve, retryAttempt.delay));
        }

        await operation();
        return; // Success
        
      } catch (error) {
        lastError = error;
        
        // Record failed attempt
        setRetryAttempts(prev => prev.map(retryAttempt => 
          retryAttempt.messageId === message.id && retryAttempt.attempt === attempt
            ? { ...retryAttempt, error: error instanceof Error ? error.message : String(error) }
            : retryAttempt
        ));

        // Check if we should continue retrying
        const errorCode = error instanceof Error ? error.message : String(error);
        const shouldRetry = retryConfig.retryOnCodes.some(code => errorCode.includes(code));
        
        if (!shouldRetry || attempt === maxRetries) {
          throw error;
        }
      }
    }

    throw lastError;
  };

  const calculateRetryDelay = (attempt: number): number => {
    if (!retryConfig.exponentialBackoff) {
      return retryConfig.baseDelay;
    }
    
    const delay = retryConfig.baseDelay * Math.pow(2, attempt);
    return Math.min(delay, retryConfig.maxDelay);
  };

  const requestRetryConfirmation = async (message: ChatMessage, error: any) => {
    await requestUserConfirmation({
      id: `retry-confirm-${Date.now()}`,
      type: "error_recovery",
      title: "Retry Failed Message?",
      message: "The previous message failed to send. Would you like to retry?",
      details: [
        { label: "Error", value: error instanceof Error ? error.message : String(error), critical: true },
        { label: "Message", value: message.content.slice(0, 100) + "..." },
        { label: "Retry Count", value: String(message.retryCount || 0) }
      ],
      actions: [
        { id: "retry", label: "Retry Now", type: "confirm" },
        { id: "retry-smart", label: "Smart Retry", type: "confirm" },
        { id: "cancel", label: "Cancel", type: "cancel", variant: "secondary" }
      ],
      onConfirm: (actionId) => {
        if (actionId === "retry" || actionId === "retry-smart") {
          retryMessage(message, actionId === "retry-smart");
        }
        setPendingConfirmation(null);
      },
      onCancel: () => {
        setPendingConfirmation(null);
      }
    });
  };

  const retryMessage = async (message: ChatMessage, useSmartRetry: boolean = true) => {
    const updatedMessage = {
      ...message,
      retryCount: (message.retryCount || 0) + 1,
      status: "pending" as const,
      metadata: {
        ...message.metadata,
        userConfirmed: true
      }
    };

    // Record user-initiated retry
    const retryAttempt: RetryAttempt = {
      id: `user-retry-${Date.now()}`,
      messageId: message.id,
      attempt: updatedMessage.retryCount,
      timestamp: new Date(),
      delay: 0,
      userInitiated: true
    };
    
    setRetryAttempts(prev => [...prev, retryAttempt]);

    if (useSmartRetry) {
      await executeMessageSending(updatedMessage);
    } else {
      await sendMessageWithRetry(updatedMessage);
    }
  };

  const handleStreamingResponse = async (response: Response, userMessage: ChatMessage) => {
    const stream = response.body;
    if (!stream) throw new Error("No response stream");

    const reader = stream.getReader();
    let aiMessage: ChatMessage = {
      id: `ai-${Date.now()}`,
      role: "assistant",
      content: "",
      timestamp: new Date(),
      status: "pending",
      metadata: { 
        toolsUsed: [], 
        fileChanges: [],
        requestId: userMessage.metadata?.requestId,
      },
    };

    setMessages(prev => [...prev, aiMessage]);

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = new TextDecoder().decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.content) {
                setMessages(prev => prev.map(msg => 
                  msg.id === aiMessage.id 
                    ? { ...msg, content: msg.content + data.content }
                    : msg
                ));
              }
              
              if (data.toolCall) {
                setMessages(prev => prev.map(msg => 
                  msg.id === aiMessage.id 
                    ? { 
                        ...msg, 
                        metadata: {
                          ...msg.metadata,
                          toolsUsed: [...(msg.metadata?.toolsUsed || []), data.toolCall.name],
                        }
                      }
                    : msg
                ));
                
                setMetrics(prev => ({ 
                  ...prev, 
                  businessLogicExecutions: prev.businessLogicExecutions + 1,
                  filesModified: data.toolCall.name === "edit_file" 
                    ? prev.filesModified + 1 
                    : prev.filesModified,
                }));
              }

              if (data.error) {
                throw new Error(data.error.message || "Stream error");
              }

            } catch (parseError) {
              console.warn("Failed to parse stream data:", parseError);
            }
          }
        }
      }

      // Mark AI response as complete
      setMessages(prev => prev.map(msg => 
        msg.id === aiMessage.id 
          ? { ...msg, status: "success" as const }
          : msg
      ));

    } catch (streamError) {
      // Mark AI response as error
      setMessages(prev => prev.map(msg => 
        msg.id === aiMessage.id 
          ? { 
              ...msg, 
              status: "error" as const,
              error: {
                message: streamError instanceof Error ? streamError.message : "Stream error",
                recoverable: true,
              }
            }
          : msg
      ));

      throw streamError;
    }
  };

  const clearSession = async () => {
    try {
      await fetch(`/api/chat/${appId}/clear`, { method: "DELETE" });
      setMessages([]);
      setCurrentError(null);
      setMetrics({
        messagesProcessed: 0,
        filesModified: 0,
        businessLogicExecutions: 0,
        sessionDuration: 0,
        lastActivity: new Date(),
        errorCount: 0,
        retryCount: 0,
        successRate: 100,
      });
      sessionStartTime.current = new Date();
    } catch (error) {
      handleError(error as Error, null, "Failed to clear session");
    }
  };

  const getStatusIcon = (status?: string) => {
    switch (status) {
      case "pending":
        return <Loader2 className="h-3 w-3 animate-spin text-blue-500" />;
      case "success":
        return <CheckCircle className="h-3 w-3 text-green-500" />;
      case "error":
        return <AlertCircle className="h-3 w-3 text-red-500" />;
      case "retrying":
        return <RefreshCw className="h-3 w-3 animate-spin text-orange-500" />;
      default:
        return null;
    }
  };

  const getMessageBorderStyle = (message: ChatMessage) => {
    if (message.status === "error") return "border-l-4 border-red-500";
    if (message.status === "pending") return "border-l-4 border-blue-500";
    if (message.status === "success") return "border-l-4 border-green-500";
    return "";
  };

  return (
    <div className="flex h-full flex-col space-y-4">
      {/* Enhanced Metrics Dashboard */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center space-x-2">
              <MessageSquare className="h-5 w-5" />
              <span>Enhanced Enterprise Chat</span>
              <div className="flex items-center space-x-2">
                {sessionActive && (
                  <div className="flex items-center space-x-1">
                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                    <span className="text-sm text-green-600">Online</span>
                  </div>
                )}
                <div className="flex items-center space-x-1">
                  <Shield className="h-4 w-4 text-blue-500" />
                  <span className="text-sm">{metrics.successRate}% Success</span>
                </div>
              </div>
            </CardTitle>
            <div className="flex space-x-2">
              <Button variant="outline" size="sm" onClick={clearSession}>
                <RefreshCw className="mr-1 h-4 w-4" />
                Clear
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
            <div className="flex items-center space-x-2">
              <FileText className="h-4 w-4 text-blue-500" />
              <span>{metrics.messagesProcessed} Messages</span>
            </div>
            <div className="flex items-center space-x-2">
              <Activity className="h-4 w-4 text-green-500" />
              <span>{metrics.filesModified} Files</span>
            </div>
            <div className="flex items-center space-x-2">
              <Zap className="h-4 w-4 text-yellow-500" />
              <span>{metrics.businessLogicExecutions} Executions</span>
            </div>
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4 text-red-500" />
              <span>{metrics.errorCount} Errors</span>
            </div>
            <div className="flex items-center space-x-2">
              <RefreshCw className="h-4 w-4 text-orange-500" />
              <span>{metrics.retryCount} Retries</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Error Prompt Modal */}
      {currentError && (
        <Card className="border-red-500 bg-red-50">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertCircle className="h-5 w-5 text-red-500" />
                <CardTitle className="text-red-700">Action Required</CardTitle>
              </div>
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => setCurrentError(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-red-700">{currentError.message}</p>
              
              <div className="flex flex-wrap gap-2">
                {currentError.suggestedActions.map((action, index) => (
                  <Button
                    key={index}
                    variant="outline"
                    size="sm"
                    onClick={() => handleErrorAction(action.action)}
                    className="border-red-300 text-red-700 hover:bg-red-100"
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
              
              <div className="text-sm text-red-600 bg-red-100 p-2 rounded">
                <strong>Suggested:</strong> {currentError.suggestedActions[0]?.description}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Messages */}
      <Card className="flex-1">
        <CardContent className="p-0">
          <div className="h-96 p-4 overflow-y-auto">
            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg p-3 ${getMessageBorderStyle(message)} ${
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : message.role === "assistant"
                        ? "bg-secondary"
                        : message.role === "error"
                        ? "bg-red-100 text-red-800"
                        : "bg-yellow-100 text-yellow-800"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-semibold uppercase">
                          {message.role}
                        </span>
                        {getStatusIcon(message.status)}
                      </div>
                      <div className="flex items-center space-x-2">
                        {message.retryCount && message.retryCount > 0 && (
                          <span className="text-xs bg-orange-200 text-orange-800 px-1 rounded">
                            Retry {message.retryCount}
                          </span>
                        )}
                        <span className="text-xs opacity-70">
                          {message.timestamp.toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                    
                    <div className="whitespace-pre-wrap">{message.content}</div>
                    
                    {message.error && (
                      <div className="mt-2 text-xs bg-red-200 text-red-700 p-2 rounded">
                        Error: {message.error.message}
                      </div>
                    )}
                    
                    {message.metadata?.toolsUsed && message.metadata.toolsUsed.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {message.metadata.toolsUsed.map((tool, i) => (
                          <span key={i} className="text-xs bg-blue-200 text-blue-700 px-2 py-1 rounded">
                            🔧 {tool}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              
              <div ref={messagesEndRef} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Enhanced Input */}
      <Card>
        <CardContent className="p-4">
          <div className="flex space-x-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
              placeholder="Enter your message... (Shift+Enter for new line)"
              className="flex-1"
              disabled={isLoading}
              maxLength={10000}
            />
            <Button 
              onClick={sendMessage} 
              disabled={isLoading || !input.trim()}
              className="min-w-[80px]"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="mr-1 h-4 w-4" />
                  Send
                </>
              )}
            </Button>
          </div>
          
          <div className="flex items-center justify-between mt-2 text-xs text-gray-500">
            <span>{input.length}/10000 characters</span>
            <div className="flex items-center space-x-4">
              <span>Success Rate: {metrics.successRate}%</span>
              <span>Errors: {metrics.errorCount}</span>
              <span>Retries: {metrics.retryCount}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowRetryHistory(!showRetryHistory)}
                className="text-xs"
              >
                <History className="h-3 w-3 mr-1" />
                Retry History
                {showRetryHistory ? <ChevronUp className="h-3 w-3 ml-1" /> : <ChevronDown className="h-3 w-3 ml-1" />}
              </Button>
            </div>
          </div>

          {/* Retry History Panel */}
          {showRetryHistory && retryAttempts.length > 0 && (
            <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <div className="text-sm font-medium mb-2">Recent Retry Attempts</div>
              <ScrollArea className="max-h-32">
                {retryAttempts.slice(-10).map((attempt) => (
                  <div key={attempt.id} className="flex items-center justify-between py-1 text-xs">
                    <span className="flex items-center space-x-2">
                      {attempt.userInitiated ? (
                        <Badge variant="info" className="text-xs">User</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">Auto</Badge>
                      )}
                      <span>Attempt #{attempt.attempt}</span>
                    </span>
                    <span className="text-gray-500">
                      {new Date(attempt.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </ScrollArea>
            </div>
          )}
        </CardContent>
      </Card>

      {/* User Confirmation Dialog */}
      {pendingConfirmation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <Card className="max-w-lg w-full mx-4">
            <CardHeader>
              <div className="flex items-center space-x-2">
                {pendingConfirmation.type === "error_recovery" && <AlertTriangle className="h-5 w-5 text-yellow-500" />}
                {pendingConfirmation.type === "critical_action" && <AlertCircle className="h-5 w-5 text-red-500" />}
                {pendingConfirmation.type === "file_changes" && <FileText className="h-5 w-5 text-blue-500" />}
                {pendingConfirmation.type === "business_logic" && <Zap className="h-5 w-5 text-green-500" />}
                <CardTitle>{pendingConfirmation.title}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p>{pendingConfirmation.message}</p>
              
              {pendingConfirmation.details.length > 0 && (
                <div className="space-y-2">
                  <Separator />
                  {pendingConfirmation.details.map((detail, index) => (
                    <div key={index} className="flex justify-between items-start">
                      <span className="font-medium text-sm">{detail.label}:</span>
                      <span className={`text-sm max-w-xs text-right ${detail.critical ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                        {detail.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              
              <Separator />
              
              <div className="flex justify-end space-x-2">
                {pendingConfirmation.actions.map((action) => (
                  <Button
                    key={action.id}
                    variant={action.variant || "default"}
                    onClick={() => pendingConfirmation.onConfirm(action.id)}
                    className="min-w-[80px]"
                  >
                    {action.type === "confirm" && <CheckSquare className="h-4 w-4 mr-1" />}
                    {action.type === "cancel" && <X className="h-4 w-4 mr-1" />}
                    {action.type === "modify" && <Edit3 className="h-4 w-4 mr-1" />}
                    {action.label}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Enhanced Error Display */}
      {currentError && (
        <div className="fixed bottom-4 right-4 max-w-md">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error Occurred</AlertTitle>
            <AlertDescription className="mt-2">
              <p>{currentError.message}</p>
              {currentError.suggestedActions.length > 0 && (
                <div className="mt-3 space-x-2">
                  {currentError.suggestedActions.map((action, index) => (
                    <Button
                      key={index}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (action.action === "retry") {
                          retryMessage(currentError.originalMessage, true);
                        } else if (action.action === "dismiss") {
                          setCurrentError(null);
                        }
                      }}
                    >
                      {action.action === "retry" && <RotateCcw className="h-3 w-3 mr-1" />}
                      {action.action === "dismiss" && <X className="h-3 w-3 mr-1" />}
                      {action.label}
                    </Button>
                  ))}
                </div>
              )}
            </AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}
