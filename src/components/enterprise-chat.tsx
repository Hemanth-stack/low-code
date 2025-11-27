/**
 * Enterprise-Grade Interactive Chat Console
 * 
 * Features:
 * - Real-time conversation tracking
 * - Advanced code editing capabilities
 * - Business logic management
 * - Session persistence
 * - Scalable architecture
 */

"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Code, 
  Terminal, 
  Save, 
  RefreshCw, 
  Settings, 
  History,
  FileText,
  Database,
  Cpu,
  Activity,
  Zap
} from "lucide-react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  metadata?: {
    stepId?: string;
    toolsUsed?: string[];
    fileChanges?: string[];
    businessContext?: any;
  };
}

interface EnterpriseMetrics {
  messagesProcessed: number;
  filesModified: number;
  businessLogicExecutions: number;
  sessionDuration: number;
  lastActivity: Date;
}

export function EnterpriseChat({ appId }: { appId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [metrics, setMetrics] = useState<EnterpriseMetrics>({
    messagesProcessed: 0,
    filesModified: 0,
    businessLogicExecutions: 0,
    sessionDuration: 0,
    lastActivity: new Date(),
  });
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sessionStartTime = useRef<Date>(new Date());

  // Initialize enterprise session
  useEffect(() => {
    initializeEnterpriseSession();
    const interval = setInterval(updateMetrics, 5000);
    return () => clearInterval(interval);
  }, [appId]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const initializeEnterpriseSession = async () => {
    try {
      setSessionActive(true);
      sessionStartTime.current = new Date();
      
      // Load conversation history
      const response = await fetch(`/api/chat/${appId}/history`);
      if (response.ok) {
        const history = await response.json();
        setMessages(history.messages || []);
        setMetrics(prev => ({
          ...prev,
          messagesProcessed: history.messages?.length || 0,
        }));
      }
      
      console.log("🚀 Enterprise chat session initialized");
    } catch (error) {
      console.error("Failed to initialize chat session:", error);
    }
  };

  const updateMetrics = () => {
    setMetrics(prev => ({
      ...prev,
      sessionDuration: Math.floor((Date.now() - sessionStartTime.current.getTime()) / 1000),
      lastActivity: new Date(),
    }));
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: input.trim(),
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch(`/api/chat/${appId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMessage }),
      });

      if (response.ok) {
        const stream = response.body;
        if (stream) {
          const reader = stream.getReader();
          let aiMessage: ChatMessage = {
            id: `ai-${Date.now()}`,
            role: "assistant",
            content: "",
            timestamp: new Date(),
            metadata: { toolsUsed: [], fileChanges: [] },
          };

          setMessages(prev => [...prev, aiMessage]);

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
                } catch (parseError) {
                  console.error("Failed to parse stream data:", parseError);
                }
              }
            }
          }
        }
      }

      setMetrics(prev => ({ ...prev, messagesProcessed: prev.messagesProcessed + 2 }));
      
    } catch (error) {
      console.error("Failed to send message:", error);
      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        role: "system",
        content: `Error: ${error instanceof Error ? error.message : "Unknown error occurred"}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearSession = async () => {
    try {
      await fetch(`/api/chat/${appId}/clear`, { method: "DELETE" });
      setMessages([]);
      setMetrics({
        messagesProcessed: 0,
        filesModified: 0,
        businessLogicExecutions: 0,
        sessionDuration: 0,
        lastActivity: new Date(),
      });
      sessionStartTime.current = new Date();
    } catch (error) {
      console.error("Failed to clear session:", error);
    }
  };

  const exportConversation = () => {
    const conversationData = {
      appId,
      messages,
      metrics,
      exportedAt: new Date().toISOString(),
    };
    
    const blob = new Blob([JSON.stringify(conversationData, null, 2)], {
      type: "application/json",
    });
    
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `conversation-${appId}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col space-y-4">
      {/* Enterprise Dashboard */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center space-x-2">
              <Terminal className="h-5 w-5" />
              <span>Enterprise Chat Console</span>
              {sessionActive && (
                <Badge variant="default" className="ml-2">
                  <Activity className="mr-1 h-3 w-3" />
                  Active
                </Badge>
              )}
            </CardTitle>
            <div className="flex space-x-2">
              <Button variant="outline" size="sm" onClick={exportConversation}>
                <Save className="mr-1 h-4 w-4" />
                Export
              </Button>
              <Button variant="outline" size="sm" onClick={clearSession}>
                <RefreshCw className="mr-1 h-4 w-4" />
                Clear
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div className="flex items-center space-x-2">
              <FileText className="h-4 w-4 text-blue-500" />
              <span>{metrics.messagesProcessed} Messages</span>
            </div>
            <div className="flex items-center space-x-2">
              <Code className="h-4 w-4 text-green-500" />
              <span>{metrics.filesModified} Files Modified</span>
            </div>
            <div className="flex items-center space-x-2">
              <Zap className="h-4 w-4 text-yellow-500" />
              <span>{metrics.businessLogicExecutions} Logic Executions</span>
            </div>
            <div className="flex items-center space-x-2">
              <Cpu className="h-4 w-4 text-purple-500" />
              <span>{Math.floor(metrics.sessionDuration / 60)}m {metrics.sessionDuration % 60}s Session</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Messages */}
      <Card className="flex-1">
        <CardContent className="p-0">
          <ScrollArea className="h-96 p-4">
            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg p-3 ${
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : message.role === "assistant"
                        ? "bg-secondary"
                        : "bg-yellow-100 text-yellow-800"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <Badge variant="outline" className="text-xs">
                        {message.role}
                      </Badge>
                      <span className="text-xs opacity-70">
                        {message.timestamp.toLocaleTimeString()}
                      </span>
                    </div>
                    
                    <div className="whitespace-pre-wrap">{message.content}</div>
                    
                    {message.metadata?.toolsUsed && message.metadata.toolsUsed.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {message.metadata.toolsUsed.map((tool, i) => (
                          <Badge key={i} variant="secondary" className="text-xs">
                            🔧 {tool}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-secondary rounded-lg p-3 max-w-[80%]">
                    <div className="flex items-center space-x-2">
                      <div className="animate-spin h-4 w-4 border-2 border-primary border-t-transparent rounded-full" />
                      <span>Processing...</span>
                    </div>
                  </div>
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Input */}
      <Card>
        <CardContent className="p-4">
          <div className="flex space-x-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="Enter your message or business logic requirements..."
              className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              disabled={isLoading}
            />
            <Button onClick={sendMessage} disabled={isLoading || !input.trim()}>
              Send
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
