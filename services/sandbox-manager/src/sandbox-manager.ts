import { KubernetesApi } from './k8s-api';
import { GitRepository, GitRepositoryInfo } from './git-repository';
import { logger } from './logger';
import { config } from './config';
import { v4 as uuidv4 } from 'uuid';

export interface SandboxInfo {
  id: string;
  userId: string;
  appId: string;
  repository: GitRepositoryInfo;
  namespace: string;
  url: string;
  status: 'creating' | 'ready' | 'error' | 'stopping';
  createdAt: Date;
  mcpUrl?: string;
}

export interface CreateSandboxRequest {
  repoUrl: string;
  userId: string;
  appId: string;
  name?: string;
}

export class SandboxManager {
  private sandboxes: Map<string, SandboxInfo> = new Map();
  
  constructor(
    private k8sApi: KubernetesApi,
    private gitRepo: GitRepository
  ) {}

  async createSandbox(request: CreateSandboxRequest): Promise<SandboxInfo> {
    const sandboxId = uuidv4();
    const namespace = `${config.sandboxNamespace}-${sandboxId.substring(0, 8)}`;
    
    logger.info(`Creating sandbox ${sandboxId} for user ${request.userId}`);

    try {
      // Clone the repository
      const repository = await this.gitRepo.cloneRepository(request.repoUrl, request.name);
      
      // Create sandbox info
      const sandbox: SandboxInfo = {
        id: sandboxId,
        userId: request.userId,
        appId: request.appId,
        repository,
        namespace,
        url: `http://${namespace}.${config.sandboxNamespace}.svc.cluster.local:3000`,
        status: 'creating',
        createdAt: new Date()
      };

      this.sandboxes.set(sandboxId, sandbox);

      // Create Kubernetes resources
      await this.deployToKubernetes(sandbox);
      
      return sandbox;
    } catch (error) {
      logger.error(`Failed to create sandbox ${sandboxId}:`, error);
      // Cleanup on failure
      this.sandboxes.delete(sandboxId);
      throw error;
    }
  }

  private async deployToKubernetes(sandbox: SandboxInfo): Promise<void> {
    try {
      // Create namespace
      await this.k8sApi.createNamespace(sandbox.namespace);

      // Create deployment
      const deployment = this.createDeploymentManifest(sandbox);
      await this.k8sApi.createDeployment(sandbox.namespace, deployment);

      // Create service
      const service = this.createServiceManifest(sandbox);
      await this.k8sApi.createService(sandbox.namespace, service);

      // Wait for deployment to be ready
      const isReady = await this.k8sApi.waitForDeployment(sandbox.namespace, `sandbox-${sandbox.id}`);
      
      if (isReady) {
        sandbox.status = 'ready';
        sandbox.mcpUrl = `http://sandbox-${sandbox.id}.${sandbox.namespace}.svc.cluster.local:3001`;
        logger.info(`Sandbox ${sandbox.id} is ready`);
      } else {
        sandbox.status = 'error';
        logger.error(`Sandbox ${sandbox.id} failed to become ready`);
      }
    } catch (error) {
      sandbox.status = 'error';
      logger.error(`Failed to deploy sandbox ${sandbox.id} to Kubernetes:`, error);
      throw error;
    }
  }

  private createDeploymentManifest(sandbox: SandboxInfo) {
    return {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: `sandbox-${sandbox.id}`,
        namespace: sandbox.namespace,
        labels: {
          app: 'sandbox',
          'sandbox-id': sandbox.id,
          'user-id': sandbox.userId
        }
      },
      spec: {
        replicas: 1,
        selector: {
          matchLabels: {
            app: 'sandbox',
            'sandbox-id': sandbox.id
          }
        },
        template: {
          metadata: {
            labels: {
              app: 'sandbox',
              'sandbox-id': sandbox.id
            }
          },
          spec: {
            containers: [
              {
                name: 'dev-server',
                image: 'node:18-alpine',
                command: ['/bin/sh'],
                args: ['-c', `
                  cd /workspace &&
                  npm install &&
                  npm run dev || npm start || node index.js || python -m http.server 3000
                `],
                ports: [
                  { containerPort: 3000, name: 'http' },
                  { containerPort: 3001, name: 'mcp' }
                ],
                env: [
                  { name: 'NODE_ENV', value: 'development' },
                  { name: 'PORT', value: '3000' }
                ],
                volumeMounts: [
                  {
                    name: 'workspace',
                    mountPath: '/workspace'
                  }
                ],
                resources: {
                  requests: {
                    memory: '512Mi',
                    cpu: '250m'
                  },
                  limits: {
                    memory: '2Gi',
                    cpu: '1000m'
                  }
                }
              },
              {
                name: 'mcp-server',
                image: 'adorable/mcp-server:latest',
                ports: [
                  { containerPort: 3001, name: 'mcp' }
                ],
                env: [
                  { name: 'WORKSPACE_PATH', value: '/workspace' },
                  { name: 'PORT', value: '3001' }
                ],
                volumeMounts: [
                  {
                    name: 'workspace',
                    mountPath: '/workspace'
                  }
                ],
                resources: {
                  requests: {
                    memory: '256Mi',
                    cpu: '100m'
                  },
                  limits: {
                    memory: '512Mi',
                    cpu: '500m'
                  }
                }
              }
            ],
            volumes: [
              {
                name: 'workspace',
                hostPath: {
                  path: sandbox.repository.localPath,
                  type: 'Directory'
                }
              }
            ]
          }
        }
      }
    };
  }

  private createServiceManifest(sandbox: SandboxInfo) {
    return {
      apiVersion: 'v1',
      kind: 'Service',
      metadata: {
        name: `sandbox-${sandbox.id}`,
        namespace: sandbox.namespace,
        labels: {
          app: 'sandbox',
          'sandbox-id': sandbox.id
        }
      },
      spec: {
        selector: {
          app: 'sandbox',
          'sandbox-id': sandbox.id
        },
        ports: [
          {
            name: 'http',
            port: 3000,
            targetPort: 3000
          },
          {
            name: 'mcp',
            port: 3001,
            targetPort: 3001
          }
        ],
        type: 'ClusterIP'
      }
    };
  }

  async deleteSandbox(sandboxId: string): Promise<void> {
    const sandbox = this.sandboxes.get(sandboxId);
    if (!sandbox) {
      throw new Error(`Sandbox ${sandboxId} not found`);
    }

    try {
      sandbox.status = 'stopping';
      
      // Delete Kubernetes namespace (this will delete all resources in it)
      await this.k8sApi.deleteNamespace(sandbox.namespace);
      
      // Delete git repository
      await this.gitRepo.deleteRepository(sandbox.repository.id);
      
      // Remove from memory
      this.sandboxes.delete(sandboxId);
      
      logger.info(`Successfully deleted sandbox ${sandboxId}`);
    } catch (error) {
      logger.error(`Failed to delete sandbox ${sandboxId}:`, error);
      throw error;
    }
  }

  async getSandbox(sandboxId: string): Promise<SandboxInfo | null> {
    return this.sandboxes.get(sandboxId) || null;
  }

  async listUserSandboxes(userId: string): Promise<SandboxInfo[]> {
    return Array.from(this.sandboxes.values()).filter(s => s.userId === userId);
  }

  async getProxyUrl(sandboxId: string): Promise<string | null> {
    const sandbox = this.sandboxes.get(sandboxId);
    if (!sandbox || sandbox.status !== 'ready') {
      return null;
    }
    return sandbox.url;
  }
}
