// Kubernetes Sandbox Types
// Replacement for freestyle-sandboxes types

import React from 'react';

export interface SandboxFilesystem {
  readFile: (path: string) => Promise<string>;
  writeFile: (path: string, content: string) => Promise<void>;
  readdir: (path: string) => Promise<string[]>;
  mkdir: (path: string) => Promise<void>;
  rmdir: (path: string) => Promise<void>;
  exists: (path: string) => Promise<boolean>;
  stat: (path: string) => Promise<{ isDirectory: boolean; isFile: boolean }>;
  deleteFile: (path: string) => Promise<void>;
}

export interface SandboxInfo {
  id: string;
  url: string;
  mcpUrl: string;
  status: 'creating' | 'ready' | 'error' | 'stopping';
  namespace: string;
}

export interface DevServerProps {
  repoId: string;
  actions: {
    requestDevServer: (options: { repoId: string }) => Promise<{
      ephemeralUrl: string;
      devCommandRunning: boolean;
      installCommandRunning: boolean;
      codeServerUrl?: string;
    }>;
  };
  loadingComponent?: (props: {
    iframeLoading: boolean;
    devCommandRunning: boolean;
  }) => React.ReactElement;
}

export interface DevServerHandle {
  refresh: () => void;
}
