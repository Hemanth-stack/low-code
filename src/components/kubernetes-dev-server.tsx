"use client";

import React, { forwardRef, useImperativeHandle, useState, useEffect, useRef } from 'react';
import { DevServerProps, DevServerHandle } from '@/lib/types/sandbox';

export const KubernetesDevServer = forwardRef<DevServerHandle, DevServerProps>(
  ({ repoId, actions, loadingComponent }, ref) => {
    const [sandboxUrl, setSandboxUrl] = useState<string>('');
    const [isLoading, setIsLoading] = useState(true);
    const [iframeLoading, setIframeLoading] = useState(true);
    const [devCommandRunning, setDevCommandRunning] = useState(false);
    const iframeRef = useRef<HTMLIFrameElement>(null);

    const refresh = () => {
      if (iframeRef.current) {
        setIframeLoading(true);
        iframeRef.current.src = iframeRef.current.src;
      }
    };

    useImperativeHandle(ref, () => ({
      refresh
    }));

    useEffect(() => {
      const initializeSandbox = async () => {
        try {
          setIsLoading(true);
          const result = await actions.requestDevServer({ repoId });
          setSandboxUrl(result.ephemeralUrl);
          setDevCommandRunning(result.devCommandRunning);
        } catch (error) {
          console.error('Failed to initialize sandbox:', error);
        } finally {
          setIsLoading(false);
        }
      };

      initializeSandbox();
    }, [repoId, actions]);

    const handleIframeLoad = () => {
      setIframeLoading(false);
    };

    if (isLoading || !sandboxUrl) {
      if (loadingComponent) {
        return loadingComponent({ iframeLoading, devCommandRunning });
      }
      
      return (
        <div className="flex items-center justify-center h-full">
          <div className="text-center">
            <div>Starting Kubernetes Sandbox...</div>
            <div className="animate-pulse mt-4 h-2 bg-gray-300 rounded"></div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full">
        {iframeLoading && loadingComponent && (
          <div className="absolute inset-0 z-10">
            {loadingComponent({ iframeLoading, devCommandRunning })}
          </div>
        )}
        <iframe
          ref={iframeRef}
          src={sandboxUrl}
          className="w-full h-full border-0"
          onLoad={handleIframeLoad}
          title="Application Preview"
        />
      </div>
    );
  }
);

KubernetesDevServer.displayName = 'KubernetesDevServer';
