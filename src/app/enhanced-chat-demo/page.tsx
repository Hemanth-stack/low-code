/**
 * Enhanced Chat Demo Page
 * 
 * Demonstrates advanced chat capabilities including:
 * - Smart retry mechanisms
 * - User confirmation flows
 * - Error recovery
 * - Retry history tracking
 * - Enterprise-grade metrics
 */

"use client";

import { useState } from "react";
import { EnhancedEnterpriseChat } from "@/components/enhanced-chat";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { 
  MessageSquare, 
  Zap, 
  Shield, 
  RefreshCw,
  Info,
  CheckCircle,
  AlertTriangle,
  FileText,
  Settings,
  PlayCircle
} from "lucide-react";

const DEMO_SCENARIOS = [
  {
    id: "basic",
    title: "Basic Chat",
    description: "Simple conversation without errors",
    example: "Create a simple React component that displays 'Hello World'",
    icon: MessageSquare,
    variant: "default" as const
  },
  {
    id: "critical_action",
    title: "Critical Action Confirmation",
    description: "Operations requiring user confirmation",
    example: "Delete all files in the project and reset to initial state",
    icon: AlertTriangle,
    variant: "warning" as const
  },
  {
    id: "file_changes",
    title: "File Modification",
    description: "File editing with confirmation",
    example: "Modify package.json to add 50 new dependencies for production deployment",
    icon: FileText,
    variant: "info" as const
  },
  {
    id: "error_scenario",
    title: "Error Recovery",
    description: "Simulate network errors and retry",
    example: "Test rate limiting and network timeout scenarios",
    icon: RefreshCw,
    variant: "destructive" as const
  },
  {
    id: "smart_retry",
    title: "Smart Retry Logic",
    description: "Intelligent retry with exponential backoff",
    example: "Deploy to production with automatic rollback on failure",
    icon: Zap,
    variant: "success" as const
  }
];

export default function EnhancedChatDemo() {
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);
  const [demoAppId] = useState(`demo-${Date.now()}`);

  const runDemoScenario = (scenario: typeof DEMO_SCENARIOS[0]) => {
    setSelectedScenario(scenario.id);
    // In a real implementation, you might inject test data or mock responses
    console.log(`Running demo scenario: ${scenario.title}`);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center space-y-4">
        <h1 className="text-3xl font-bold">Enhanced Enterprise Chat Demo</h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Experience advanced chat capabilities with smart retry mechanisms, 
          user confirmation flows, and enterprise-grade error handling.
        </p>
      </div>

      {/* Demo Scenarios */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <PlayCircle className="h-5 w-5" />
            <span>Demo Scenarios</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {DEMO_SCENARIOS.map((scenario) => {
              const Icon = scenario.icon;
              return (
                <Card 
                  key={scenario.id} 
                  className={`cursor-pointer transition-all hover:shadow-md ${
                    selectedScenario === scenario.id ? 'ring-2 ring-blue-500' : ''
                  }`}
                  onClick={() => runDemoScenario(scenario)}
                >
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <Icon className="h-5 w-5" />
                      <Badge variant={scenario.variant} className="text-xs">
                        {scenario.id}
                      </Badge>
                    </div>
                    <div>
                      <h3 className="font-medium">{scenario.title}</h3>
                      <p className="text-sm text-gray-600 mt-1">
                        {scenario.description}
                      </p>
                    </div>
                    <div className="border-t pt-2">
                      <p className="text-xs text-gray-500 italic">
                        &quot;{scenario.example}&quot;
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Feature Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Alert variant="info">
          <Info className="h-4 w-4" />
          <AlertTitle>Smart Retry Logic</AlertTitle>
          <AlertDescription>
            Intelligent retry mechanisms with exponential backoff, 
            error classification, and user-initiated retry options.
          </AlertDescription>
        </Alert>

        <Alert variant="warning">
          <Shield className="h-4 w-4" />
          <AlertTitle>User Confirmations</AlertTitle>
          <AlertDescription>
            Critical operations require explicit user confirmation 
            with detailed impact analysis and safety checks.
          </AlertDescription>
        </Alert>

        <Alert variant="success">
          <CheckCircle className="h-4 w-4" />
          <AlertTitle>Error Recovery</AlertTitle>
          <AlertDescription>
            Advanced error handling with contextual recovery options,
            retry history, and graceful degradation.
          </AlertDescription>
        </Alert>
      </div>

      <Separator />

      {/* Enhanced Chat Interface */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3">
          <EnhancedEnterpriseChat appId={demoAppId} />
        </div>

        {/* Feature Documentation */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2 text-lg">
                <Settings className="h-5 w-5" />
                <span>Features</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <h4 className="font-medium">Retry Mechanisms</h4>
                <ul className="list-disc list-inside text-gray-600 space-y-1">
                  <li>Exponential backoff</li>
                  <li>Smart error classification</li>
                  <li>User-initiated retries</li>
                  <li>Retry history tracking</li>
                </ul>
              </div>

              <Separator />

              <div>
                <h4 className="font-medium">Confirmation Flows</h4>
                <ul className="list-disc list-inside text-gray-600 space-y-1">
                  <li>Critical action detection</li>
                  <li>Impact analysis</li>
                  <li>User-friendly dialogs</li>
                  <li>Timeout handling</li>
                </ul>
              </div>

              <Separator />

              <div>
                <h4 className="font-medium">Error Handling</h4>
                <ul className="list-disc list-inside text-gray-600 space-y-1">
                  <li>Contextual error messages</li>
                  <li>Recovery suggestions</li>
                  <li>Error categorization</li>
                  <li>Real-time metrics</li>
                </ul>
              </div>

              <Separator />

              <div className="pt-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="w-full"
                  onClick={() => setSelectedScenario(null)}
                >
                  <RefreshCw className="h-4 w-4 mr-1" />
                  Reset Demo
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Demo Instructions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Instructions</CardTitle>
            </CardHeader>
            <CardContent className="text-sm space-y-2">
              <p>
                <strong>1.</strong> Click on a demo scenario to see it in action
              </p>
              <p>
                <strong>2.</strong> Type messages that trigger confirmations (e.g., &quot;delete files&quot;)
              </p>
              <p>
                <strong>3.</strong> Observe retry history and error handling
              </p>
              <p>
                <strong>4.</strong> Test user confirmation flows
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
