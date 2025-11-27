import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { KubernetesApi } from './k8s-api';
import { SandboxManager } from './sandbox-manager';
import { GitRepository } from './git-repository';
import { logger } from './logger';
import { validateEnv } from './config';

const app = express();
const port = process.env.PORT || 3003;

// Validate environment variables
validateEnv();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Initialize services
const k8sApi = new KubernetesApi();
const gitRepo = new GitRepository();
const sandboxManager = new SandboxManager(k8sApi, gitRepo);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Create a new sandbox
app.post('/sandbox', async (req, res) => {
  try {
    const { repoUrl, userId, appId } = req.body;
    
    if (!repoUrl || !userId || !appId) {
      return res.status(400).json({ 
        error: 'Missing required fields: repoUrl, userId, appId' 
      });
    }

    const sandbox = await sandboxManager.createSandbox({
      repoUrl,
      userId,
      appId
    });

    res.json(sandbox);
  } catch (error) {
    logger.error('Failed to create sandbox:', error);
    res.status(500).json({ 
      error: 'Failed to create sandbox',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get sandbox info
app.get('/sandbox/:sandboxId', async (req, res) => {
  try {
    const { sandboxId } = req.params;
    const sandbox = await sandboxManager.getSandbox(sandboxId);
    
    if (!sandbox) {
      return res.status(404).json({ error: 'Sandbox not found' });
    }

    res.json(sandbox);
  } catch (error) {
    logger.error('Failed to get sandbox:', error);
    res.status(500).json({ 
      error: 'Failed to get sandbox',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Delete sandbox
app.delete('/sandbox/:sandboxId', async (req, res) => {
  try {
    const { sandboxId } = req.params;
    await sandboxManager.deleteSandbox(sandboxId);
    res.json({ success: true });
  } catch (error) {
    logger.error('Failed to delete sandbox:', error);
    res.status(500).json({ 
      error: 'Failed to delete sandbox',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// List sandboxes for a user
app.get('/user/:userId/sandboxes', async (req, res) => {
  try {
    const { userId } = req.params;
    const sandboxes = await sandboxManager.listUserSandboxes(userId);
    res.json(sandboxes);
  } catch (error) {
    logger.error('Failed to list user sandboxes:', error);
    res.status(500).json({ 
      error: 'Failed to list sandboxes',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Proxy requests to sandbox
app.use('/proxy/:sandboxId/*', async (req, res) => {
  try {
    const { sandboxId } = req.params;
    const path = req.params[0];
    
    const proxyUrl = await sandboxManager.getProxyUrl(sandboxId);
    if (!proxyUrl) {
      return res.status(404).json({ error: 'Sandbox not found or not ready' });
    }

    // Forward the request to the sandbox
    const targetUrl = `${proxyUrl}/${path}`;
    // Implement proxy logic here
    res.redirect(targetUrl);
  } catch (error) {
    logger.error('Failed to proxy request:', error);
    res.status(500).json({ 
      error: 'Failed to proxy request',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

app.listen(port, () => {
  logger.info(`Sandbox manager started on port ${port}`);
});

export default app;
