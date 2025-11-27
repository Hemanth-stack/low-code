import * as k8s from '@kubernetes/client-node';
import { logger } from './logger';

export class KubernetesApi {
  private kc: k8s.KubeConfig;
  private k8sAppsApi: k8s.AppsV1Api;
  private k8sCoreApi: k8s.CoreV1Api;
  private k8sNetworkingApi: k8s.NetworkingV1Api;

  constructor() {
    this.kc = new k8s.KubeConfig();
    
    if (process.env.NODE_ENV === 'development') {
      this.kc.loadFromDefault();
    } else {
      this.kc.loadFromCluster();
    }

    this.k8sAppsApi = this.kc.makeApiClient(k8s.AppsV1Api);
    this.k8sCoreApi = this.kc.makeApiClient(k8s.CoreV1Api);
    this.k8sNetworkingApi = this.kc.makeApiClient(k8s.NetworkingV1Api);
  }

  async createNamespace(name: string): Promise<void> {
    try {
      await this.k8sCoreApi.createNamespace({
        metadata: {
          name,
          labels: {
            'app': 'adorable',
            'type': 'sandbox'
          }
        }
      });
    } catch (error: any) {
      if (error.response?.statusCode !== 409) { // Not "already exists"
        throw error;
      }
    }
  }

  async createDeployment(namespace: string, deployment: k8s.V1Deployment): Promise<k8s.V1Deployment> {
    const response = await this.k8sAppsApi.createNamespacedDeployment(namespace, deployment);
    return response.body;
  }

  async createService(namespace: string, service: k8s.V1Service): Promise<k8s.V1Service> {
    const response = await this.k8sCoreApi.createNamespacedService(namespace, service);
    return response.body;
  }

  async createIngress(namespace: string, ingress: k8s.V1Ingress): Promise<k8s.V1Ingress> {
    const response = await this.k8sNetworkingApi.createNamespacedIngress(namespace, ingress);
    return response.body;
  }

  async deleteNamespace(name: string): Promise<void> {
    try {
      await this.k8sCoreApi.deleteNamespace(name);
    } catch (error: any) {
      if (error.response?.statusCode !== 404) {
        throw error;
      }
    }
  }

  async getDeploymentStatus(namespace: string, name: string): Promise<k8s.V1Deployment | null> {
    try {
      const response = await this.k8sAppsApi.readNamespacedDeployment(name, namespace);
      return response.body;
    } catch (error: any) {
      if (error.response?.statusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  async waitForDeployment(namespace: string, name: string, timeoutMs: number = 300000): Promise<boolean> {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeoutMs) {
      const deployment = await this.getDeploymentStatus(namespace, name);
      
      if (deployment?.status?.readyReplicas === deployment?.spec?.replicas) {
        return true;
      }
      
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    return false;
  }

  async getPodLogs(namespace: string, podName: string): Promise<string> {
    try {
      const response = await this.k8sCoreApi.readNamespacedPodLog(podName, namespace);
      return response.body;
    } catch (error) {
      logger.error(`Failed to get pod logs for ${podName}:`, error);
      return '';
    }
  }
}
