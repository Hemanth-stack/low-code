import { Pool } from 'pg';
import { config } from './config';
import { logger } from './logger';
import { SandboxInfo } from './sandbox-manager';

export interface SandboxRecord {
  id: string;
  user_id: string;
  app_id: string;
  repo_url: string;
  namespace: string;
  url: string | null;
  mcp_url: string | null;
  status: 'creating' | 'ready' | 'error' | 'stopping' | 'stopped';
  created_at: Date;
  updated_at: Date;
}

export class SandboxDatabase {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString: config.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    // Test connection on startup
    this.testConnection();
  }

  private async testConnection() {
    try {
      const client = await this.pool.connect();
      await client.query('SELECT NOW()');
      client.release();
      logger.info('Database connection successful');
    } catch (error) {
      logger.error('Database connection failed:', error);
    }
  }

  async createSandbox(sandbox: SandboxInfo): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query(
        `INSERT INTO sandboxes (id, user_id, app_id, repo_url, namespace, url, mcp_url, status, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          sandbox.id,
          sandbox.userId,
          sandbox.appId,
          sandbox.repository.url,
          sandbox.namespace,
          sandbox.url,
          sandbox.mcpUrl || null,
          sandbox.status,
          sandbox.createdAt,
          new Date()
        ]
      );
      logger.info(`Sandbox ${sandbox.id} saved to database`);
    } catch (error) {
      logger.error(`Failed to save sandbox ${sandbox.id} to database:`, error);
      throw error;
    } finally {
      client.release();
    }
  }

  async getSandbox(sandboxId: string): Promise<SandboxRecord | null> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(
        'SELECT * FROM sandboxes WHERE id = $1',
        [sandboxId]
      );
      
      if (result.rows.length === 0) {
        return null;
      }

      return result.rows[0] as SandboxRecord;
    } catch (error) {
      logger.error(`Failed to get sandbox ${sandboxId} from database:`, error);
      throw error;
    } finally {
      client.release();
    }
  }

  async updateSandboxStatus(sandboxId: string, status: SandboxRecord['status'], url?: string, mcpUrl?: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      const updateFields = ['status = $2', 'updated_at = $3'];
      const values = [sandboxId, status, new Date()];
      let paramIndex = 4;

      if (url) {
        updateFields.push(`url = $${paramIndex}`);
        values.push(url);
        paramIndex++;
      }

      if (mcpUrl) {
        updateFields.push(`mcp_url = $${paramIndex}`);
        values.push(mcpUrl);
        paramIndex++;
      }

      await client.query(
        `UPDATE sandboxes SET ${updateFields.join(', ')} WHERE id = $1`,
        values
      );
      logger.info(`Sandbox ${sandboxId} status updated to ${status}`);
    } catch (error) {
      logger.error(`Failed to update sandbox ${sandboxId} status:`, error);
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteSandbox(sandboxId: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('DELETE FROM sandboxes WHERE id = $1', [sandboxId]);
      logger.info(`Sandbox ${sandboxId} deleted from database`);
    } catch (error) {
      logger.error(`Failed to delete sandbox ${sandboxId} from database:`, error);
      throw error;
    } finally {
      client.release();
    }
  }

  async getAllSandboxes(): Promise<SandboxRecord[]> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(
        'SELECT * FROM sandboxes ORDER BY created_at DESC'
      );
      return result.rows as SandboxRecord[];
    } catch (error) {
      logger.error('Failed to get all sandboxes from database:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async getSandboxesByUser(userId: string): Promise<SandboxRecord[]> {
    const client = await this.pool.connect();
    try {
      const result = await client.query(
        'SELECT * FROM sandboxes WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      return result.rows as SandboxRecord[];
    } catch (error) {
      logger.error(`Failed to get sandboxes for user ${userId}:`, error);
      throw error;
    } finally {
      client.release();
    }
  }

  async cleanup(): Promise<void> {
    await this.pool.end();
    logger.info('Database connection pool closed');
  }
}
