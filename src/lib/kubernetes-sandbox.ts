import { SandboxFilesystem } from './types/sandbox';

export interface SandboxAPI {
  createSandbox: (options: {
    repoUrl: string;
    userId: string;
    appId: string;
    name?: string;
  }) => Promise<{
    id: string;
    url: string;
    mcpUrl: string;
    namespace: string;
  }>;
  
  deleteSandbox: (sandboxId: string) => Promise<void>;
  
  getSandbox: (sandboxId: string) => Promise<{
    id: string;
    url: string;
    mcpUrl: string;
    status: string;
  } | null>;
}

// Create a simplified logger for this file
const logger = {
  info: (message: string, ...args: any[]) => console.log(`[INFO] ${message}`, ...args),
  error: (message: string, ...args: any[]) => console.error(`[ERROR] ${message}`, ...args),
};

class KubernetesSandbox implements SandboxAPI {
  private sandboxManagerUrl: string;

  constructor() {
    this.sandboxManagerUrl = process.env.SANDBOX_MANAGER_URL || 'http://sandbox-manager:3003';
  }

  async createSandbox(options: {
    repoUrl: string;
    userId: string;
    appId: string;
    name?: string;
  }) {
    try {
      const response = await fetch(`${this.sandboxManagerUrl}/sandbox`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(options),
      });

      if (!response.ok) {
        throw new Error(`Failed to create sandbox: ${response.statusText}`);
      }

      const sandbox = await response.json();
      
      return {
        id: sandbox.id,
        url: sandbox.url,
        mcpUrl: sandbox.mcpUrl || `http://sandbox-${sandbox.id}.${sandbox.namespace}.svc.cluster.local:3001`,
        namespace: sandbox.namespace,
      };
    } catch (error) {
      logger.error('Failed to create sandbox:', error);
      throw error;
    }
  }

  async deleteSandbox(sandboxId: string) {
    try {
      const response = await fetch(`${this.sandboxManagerUrl}/sandbox/${sandboxId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(`Failed to delete sandbox: ${response.statusText}`);
      }
    } catch (error) {
      logger.error('Failed to delete sandbox:', error);
      throw error;
    }
  }

  async getSandbox(sandboxId: string) {
    try {
      const response = await fetch(`${this.sandboxManagerUrl}/sandbox/${sandboxId}`);

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        throw new Error(`Failed to get sandbox: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      logger.error('Failed to get sandbox:', error);
      throw error;
    }
  }
}

class KubernetesFilesystem implements SandboxFilesystem {
  private mcpUrl: string;

  constructor(mcpUrl: string) {
    this.mcpUrl = mcpUrl;
  }

  async readFile(path: string): Promise<string> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to read file: ${response.statusText}`);
      }
      
      const result = await response.json();
      return result.content;
    } catch (error) {
      logger.error('Failed to read file:', error);
      throw error;
    }
  }

  async writeFile(path: string, content: string): Promise<void> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/write`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, content }),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to write file: ${response.statusText}`);
      }
    } catch (error) {
      logger.error('Failed to write file:', error);
      throw error;
    }
  }

  async readdir(path: string): Promise<string[]> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/readdir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to read directory: ${response.statusText}`);
      }
      
      const result = await response.json();
      return result.files;
    } catch (error) {
      logger.error('Failed to read directory:', error);
      throw error;
    }
  }

  async mkdir(path: string): Promise<void> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/mkdir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to create directory: ${response.statusText}`);
      }
    } catch (error) {
      logger.error('Failed to create directory:', error);
      throw error;
    }
  }

  async rmdir(path: string): Promise<void> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/rmdir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to remove directory: ${response.statusText}`);
      }
    } catch (error) {
      logger.error('Failed to remove directory:', error);
      throw error;
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/exists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      
      if (!response.ok) {
        return false;
      }
      
      const result = await response.json();
      return result.exists;
    } catch (error) {
      logger.error('Failed to check if file exists:', error);
      return false;
    }
  }

  async stat(path: string): Promise<{ isDirectory: boolean; isFile: boolean }> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/stat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to stat file: ${response.statusText}`);
      }
      
      const result = await response.json();
      return result.stats;
    } catch (error) {
      logger.error('Failed to stat file:', error);
      throw error;
    }
  }

  async deleteFile(path: string): Promise<void> {
    try {
      const response = await fetch(`${this.mcpUrl}/fs/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      
      if (!response.ok) {
        throw new Error(`Failed to delete file: ${response.statusText}`);
      }
    } catch (error) {
      logger.error('Failed to delete file:', error);
      throw error;
    }
  }
}

// Export a replacement for freestyle
export const sandbox = new KubernetesSandbox();

// For backward compatibility, create a freestyle-like interface
export const freestyle = {
  createGitRepository: async (options: { name: string; public: boolean; source: { type: string; url: string } }) => {
    // For now, return a mock response. In a full implementation, you would integrate with a Git service
    return {
      repoId: `repo-${Date.now()}`,
      url: options.source.url,
      name: options.name,
    };
  },

  grantGitPermission: async (options: { identityId: string; repoId: string; permission: string }) => {
    // Mock implementation
    return { success: true };
  },

  deleteGitRepository: async (options: { repoId: string }) => {
    try {
      // Delete the corresponding Kubernetes sandbox for this repoId
      await sandbox.deleteSandbox(options.repoId);
      logger.info(`Deleted sandbox for repository: ${options.repoId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Failed to delete sandbox for repository ${options.repoId}:`, error);
      // Don't throw - deletion should be non-critical
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  },

  createGitAccessToken: async (options: { identityId: string }) => {
    // Mock implementation
    return {
      id: `token-${Date.now()}`,
      token: `mock-token-${options.identityId}`,
    };
  },

  createGitIdentity: async () => {
    // Mock implementation
    return {
      id: `identity-${Date.now()}`,
    };
  },

  requestDevServer: async (options: { repoId: string }) => {
    // Create a sandbox using our Kubernetes backend
    try {
      // Get current user context - this should be replaced with actual user auth
      const userId = process.env.NODE_ENV === 'development' ? 'dev-user' : 'current-user';
      
      const sandboxInfo = await sandbox.createSandbox({
        repoUrl: `file:///workspace/${options.repoId}`, // Local file path in cluster
        userId,
        appId: options.repoId,
        name: `app-${options.repoId}`,
      });

      const fs = new KubernetesFilesystem(sandboxInfo.mcpUrl);

      return {
        ephemeralUrl: sandboxInfo.url,
        devCommandRunning: true,
        installCommandRunning: false,
        codeServerUrl: `${sandboxInfo.url}/__vscode`,
        mcpEphemeralUrl: sandboxInfo.mcpUrl,
        fs,
      };
    } catch (error) {
      logger.error('Failed to request dev server:', error);
      // Return fallback values for development
      return {
        ephemeralUrl: `http://localhost:3000/preview/${options.repoId}`,
        devCommandRunning: false,
        installCommandRunning: false,
        codeServerUrl: `http://localhost:8080`,
        mcpEphemeralUrl: `http://localhost:3001`,
        fs: new KubernetesFilesystem('http://localhost:3001'),
      };
    }
  },

  // New method for publishing apps without external services
  deployWeb: async (source: { kind: string; url: string }, options: { build: boolean; domains: string[] }) => {
    try {
      // In a full implementation, this would:
      // 1. Build the application in a container
      // 2. Deploy it to Kubernetes with Ingress rules for the domains
      // 3. Configure TLS certificates
      
      const deploymentId = `deploy-${Date.now()}`;
      logger.info(`Deploying web app ${source.url} to domains: ${options.domains.join(', ')}`);
      
      // For now, return a success response
      return {
        deploymentId,
        status: 'success',
        urls: options.domains.map(domain => `https://${domain}`),
      };
    } catch (error) {
      logger.error('Failed to deploy web app:', error);
      return {
        message: `Deployment failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  },
};
