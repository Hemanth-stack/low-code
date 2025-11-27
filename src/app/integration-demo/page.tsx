/**
 * Enhanced Chat Integration Guide
 * 
 * This file demonstrates how to integrate the enhanced chat
 * component into an existing Next.js application with
 * proper error handling and configuration.
 */

"use client";

import { useState, useEffect } from "react";
import { EnhancedEnterpriseChat } from "@/components/enhanced-chat";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { runEnhancedChatTests } from "@/lib/enhanced-chat-tester";
import { 
  CheckCircle, 
  AlertCircle, 
  Play,
  Settings,
  MessageSquare,
  Info
} from "lucide-react";

interface IntegrationConfig {
  enableSmartRetry: boolean;
  enableUserConfirmation: boolean;
  maxRetries: number;
  baseRetryDelay: number;
  enableTesting: boolean;
}

export default function EnhancedChatIntegration() {
  const [config, setConfig] = useState<IntegrationConfig>({
    enableSmartRetry: true,
    enableUserConfirmation: true,
    maxRetries: 3,
    baseRetryDelay: 1000,
    enableTesting: false
  });

  const [testResults, setTestResults] = useState<any>(null);
  const [isTestingRunning, setIsTestingRunning] = useState(false);
  const [integrationStatus, setIntegrationStatus] = useState<'ready' | 'testing' | 'error'>('ready');

  // Initialize enhanced chat configuration
  useEffect(() => {
    console.log('Enhanced Chat Configuration:', config);
    setIntegrationStatus('ready');
  }, [config]);

  const runIntegrationTests = async () => {
    setIsTestingRunning(true);
    setIntegrationStatus('testing');
    
    try {
      const results = await runEnhancedChatTests();
      setTestResults(results);
      setIntegrationStatus('ready');
    } catch (error) {
      console.error('Integration testing failed:', error);
      setIntegrationStatus('error');
    } finally {
      setIsTestingRunning(false);
    }
  };

  const updateConfig = (key: keyof IntegrationConfig, value: any) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold">Enhanced Chat Integration</h1>
        <p className="text-gray-600">
          Enterprise-grade chat with retry mechanisms and user confirmations
        </p>
      </div>

      {/* Integration Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Settings className="h-5 w-5" />
            <span>Integration Status</span>
            <Badge variant={integrationStatus === 'ready' ? 'success' : integrationStatus === 'testing' ? 'warning' : 'error'}>
              {integrationStatus.toUpperCase()}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="flex items-center space-x-2">
              <CheckCircle className={`h-4 w-4 ${config.enableSmartRetry ? 'text-green-500' : 'text-gray-300'}`} />
              <span className="text-sm">Smart Retry</span>
            </div>
            <div className="flex items-center space-x-2">
              <CheckCircle className={`h-4 w-4 ${config.enableUserConfirmation ? 'text-green-500' : 'text-gray-300'}`} />
              <span className="text-sm">User Confirmation</span>
            </div>
            <div className="flex items-center space-x-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span className="text-sm">Error Recovery</span>
            </div>
            <div className="flex items-center space-x-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span className="text-sm">Retry History</span>
            </div>
          </div>

          {/* Test Results */}
          {testResults && (
            <div className="mt-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
              <h4 className="font-medium mb-2">Test Results</h4>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">Total Tests:</span>
                  <span className="ml-2 font-medium">{testResults.total}</span>
                </div>
                <div>
                  <span className="text-gray-500">Passed:</span>
                  <span className="ml-2 font-medium text-green-600">{testResults.passed}</span>
                </div>
                <div>
                  <span className="text-gray-500">Failed:</span>
                  <span className="ml-2 font-medium text-red-600">{testResults.failed}</span>
                </div>
              </div>
            </div>
          )}

          <div className="flex space-x-2">
            <Button 
              onClick={runIntegrationTests}
              disabled={isTestingRunning}
              variant="outline"
            >
              <Play className="h-4 w-4 mr-1" />
              {isTestingRunning ? 'Testing...' : 'Run Tests'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Configuration Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Smart Retry</label>
                <input
                  type="checkbox"
                  checked={config.enableSmartRetry}
                  onChange={(e) => updateConfig('enableSmartRetry', e.target.checked)}
                  className="rounded"
                />
              </div>
              
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">User Confirmation</label>
                <input
                  type="checkbox"
                  checked={config.enableUserConfirmation}
                  onChange={(e) => updateConfig('enableUserConfirmation', e.target.checked)}
                  className="rounded"
                />
              </div>
              
              <div className="space-y-2">
                <label className="text-sm font-medium">Max Retries</label>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={config.maxRetries}
                  onChange={(e) => updateConfig('maxRetries', parseInt(e.target.value))}
                  className="w-full"
                />
                <span className="text-xs text-gray-500">{config.maxRetries} attempts</span>
              </div>
              
              <div className="space-y-2">
                <label className="text-sm font-medium">Base Retry Delay</label>
                <input
                  type="range"
                  min="500"
                  max="5000"
                  step="250"
                  value={config.baseRetryDelay}
                  onChange={(e) => updateConfig('baseRetryDelay', parseInt(e.target.value))}
                  className="w-full"
                />
                <span className="text-xs text-gray-500">{config.baseRetryDelay}ms</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          {/* Enhanced Chat Component */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <MessageSquare className="h-5 w-5" />
                <span>Live Chat Interface</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <EnhancedEnterpriseChat appId="integration-demo" />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Integration Guide */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Info className="h-5 w-5" />
            <span>Integration Guide</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Quick Start:</strong> Import and use the EnhancedEnterpriseChat component in your application.
              The component includes built-in retry logic, user confirmations, and error handling.
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="font-medium mb-2">Features Included:</h4>
              <ul className="text-sm space-y-1 text-gray-600">
                <li>• Exponential backoff retry logic</li>
                <li>• Smart error classification</li>
                <li>• User confirmation dialogs</li>
                <li>• Retry history tracking</li>
                <li>• Real-time metrics</li>
                <li>• Enterprise-grade error handling</li>
              </ul>
            </div>

            <div>
              <h4 className="font-medium mb-2">Configuration Options:</h4>
              <ul className="text-sm space-y-1 text-gray-600">
                <li>• Enable/disable smart retry</li>
                <li>• Configure retry parameters</li>
                <li>• Customize confirmation flows</li>
                <li>• Set error handling behavior</li>
                <li>• Configure timeout settings</li>
                <li>• Customize UI components</li>
              </ul>
            </div>
          </div>

          <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <h4 className="font-medium mb-2">Example Usage:</h4>
            <pre className="text-sm text-gray-600">
{`import { EnhancedEnterpriseChat } from "@/components/enhanced-chat";

export default function MyApp() {
  return (
    <div>
      <EnhancedEnterpriseChat 
        appId="your-app-id"
        config={{
          enableSmartRetry: true,
          enableUserConfirmation: true,
          maxRetries: 3
        }}
      />
    </div>
  );
}`}
            </pre>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
