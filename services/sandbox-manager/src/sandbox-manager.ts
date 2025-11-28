import { KubernetesApi } from './k8s-api';
import { GitRepository, GitRepositoryInfo } from './git-repository';
import { logger } from './logger';
import { config } from './config';
import { v4 as uuidv4 } from 'uuid';
import { SandboxDatabase } from './database';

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
  private database: SandboxDatabase;
  
  constructor(
    private k8sApi: KubernetesApi,
    private gitRepo: GitRepository
  ) {
    this.database = new SandboxDatabase();
  }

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

      // Save to database instead of in-memory map
      await this.database.createSandbox(sandbox);

      // Create Kubernetes resources
      await this.deployToKubernetes(sandbox);
      
      return sandbox;
    } catch (error) {
      logger.error(`Failed to create sandbox ${sandboxId}:`, error);
      // Cleanup on failure - remove from database
      try {
        await this.database.deleteSandbox(sandboxId);
      } catch (dbError) {
        logger.error(`Failed to cleanup sandbox ${sandboxId} from database:`, dbError);
      }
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
        const mcpUrl = `http://sandbox-${sandbox.id}.${sandbox.namespace}.svc.cluster.local:3001`;
        await this.database.updateSandboxStatus(sandbox.id, 'ready', sandbox.url, mcpUrl);
        logger.info(`Sandbox ${sandbox.id} is ready`);
      } else {
        await this.database.updateSandboxStatus(sandbox.id, 'error');
        logger.error(`Sandbox ${sandbox.id} failed to become ready`);
      }
    } catch (error) {
      await this.database.updateSandboxStatus(sandbox.id, 'error');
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
            initContainers: [
              {
                name: 'workspace-setup',
                image: 'busybox:1.35',
                command: ['sh', '-c'],
                args: [`
                  mkdir -p /workspace/${sandbox.id} && 
                  chown -R 1000:1000 /workspace/${sandbox.id}
                `],
                volumeMounts: [
                  {
                    name: 'workspace',
                    mountPath: '/workspace'
                  }
                ]
              }
            ],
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
                    mountPath: '/workspace',
                    subPath: sandbox.id  // Isolate each sandbox workspace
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
                    mountPath: '/workspace',
                    subPath: sandbox.id  // Isolate each sandbox workspace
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
                persistentVolumeClaim: {
                  claimName: 'workspace-pvc'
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
    const sandbox = await this.getSandbox(sandboxId);
    if (!sandbox) {
      throw new Error(`Sandbox ${sandboxId} not found`);
    }

    try {
      // Update status to stopping
      await this.database.updateSandboxStatus(sandboxId, 'stopping');
      
      // Delete Kubernetes namespace (this will delete all resources in it)
      await this.k8sApi.deleteNamespace(sandbox.namespace);
      
      // Delete git repository
      await this.gitRepo.deleteRepository(sandbox.repository.id);
      
      // Remove from database
      await this.database.deleteSandbox(sandboxId);
      
      logger.info(`Successfully deleted sandbox ${sandboxId}`);
    } catch (error) {
      logger.error(`Failed to delete sandbox ${sandboxId}:`, error);
      throw error;
    }
  }

  async getSandbox(sandboxId: string): Promise<SandboxInfo | null> {
    const record = await this.database.getSandbox(sandboxId);
    if (!record) return null;
    
    // Convert database record to SandboxInfo
    return {
      id: record.id,
      userId: record.user_id,
      appId: record.app_id,
      repository: { 
        id: record.id, 
        url: record.repo_url, 
        name: `sandbox-${record.id}`,
        localPath: `/app/workspace/${record.id}`
      },
      namespace: record.namespace,
      url: record.url || '',
      status: record.status === 'stopped' ? 'stopping' : record.status,
      createdAt: record.created_at,
      mcpUrl: record.mcp_url || undefined,
    };
  }

  async listUserSandboxes(userId: string): Promise<SandboxInfo[]> {
    const records = await this.database.getSandboxesByUser(userId);
    return records.map(record => ({
      id: record.id,
      userId: record.user_id,
      appId: record.app_id,
      repository: { 
        id: record.id, 
        url: record.repo_url, 
        name: `sandbox-${record.id}`,
        localPath: `/app/workspace/${record.id}`
      },
      namespace: record.namespace,
      url: record.url || '',
      status: record.status === 'stopped' ? 'stopping' : record.status,
      createdAt: record.created_at,
      mcpUrl: record.mcp_url || undefined,
    }));
  }

  async getProxyUrl(sandboxId: string): Promise<string | null> {
    const sandbox = await this.getSandbox(sandboxId);
    if (!sandbox || sandbox.status !== 'ready') {
      return null;
    }
    return sandbox.url;
  }
}
