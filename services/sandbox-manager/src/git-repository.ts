import { v4 as uuidv4 } from 'uuid';
import { logger } from './logger';
import * as fs from 'fs';
import * as path from 'path';
import * as git from 'isomorphic-git';

export interface GitRepositoryInfo {
  id: string;
  name: string;
  url: string;
  localPath: string;
}

export class GitRepository {
  private readonly basePath: string;

  constructor() {
    this.basePath = process.env.WORKSPACE_PATH || '/app/workspace';
    this.ensureBaseDirectory();
  }

  private ensureBaseDirectory() {
    if (!fs.existsSync(this.basePath)) {
      fs.mkdirSync(this.basePath, { recursive: true });
    }
  }

  async cloneRepository(repoUrl: string, name?: string): Promise<GitRepositoryInfo> {
    const id = uuidv4();
    const repoName = name || `repo-${id}`;
    const localPath = path.join(this.basePath, id);

    try {
      logger.info(`Cloning repository ${repoUrl} to ${localPath}`);
      
      // Ensure directory exists
      fs.mkdirSync(localPath, { recursive: true });

      // Clone the repository
      await git.clone({
        fs,
        http: require('isomorphic-git/http/node'),
        dir: localPath,
        url: repoUrl,
        singleBranch: true,
        depth: 1
      });

      const repository: GitRepositoryInfo = {
        id,
        name: repoName,
        url: repoUrl,
        localPath
      };

      logger.info(`Successfully cloned repository ${id}`);
      return repository;
    } catch (error) {
      logger.error(`Failed to clone repository ${repoUrl}:`, error);
      // Clean up on failure
      try {
        if (fs.existsSync(localPath)) {
          fs.rmSync(localPath, { recursive: true, force: true });
        }
      } catch (cleanupError) {
        logger.error(`Failed to cleanup after clone failure:`, cleanupError);
      }
      throw error;
    }
  }

  async deleteRepository(repoId: string): Promise<void> {
    const localPath = path.join(this.basePath, repoId);
    
    try {
      if (fs.existsSync(localPath)) {
        fs.rmSync(localPath, { recursive: true, force: true });
        logger.info(`Deleted repository ${repoId}`);
      }
    } catch (error) {
      logger.error(`Failed to delete repository ${repoId}:`, error);
      throw error;
    }
  }

  getRepositoryPath(repoId: string): string {
    return path.join(this.basePath, repoId);
  }

  async getRepositoryInfo(repoId: string): Promise<GitRepositoryInfo | null> {
    const localPath = path.join(this.basePath, repoId);
    
    if (!fs.existsSync(localPath)) {
      return null;
    }

    try {
      // Try to read git config to get the remote URL
      const gitDir = path.join(localPath, '.git');
      let url = '';
      let name = `repo-${repoId}`;

      if (fs.existsSync(gitDir)) {
        // Read remote origin URL if available
        try {
          const configPath = path.join(gitDir, 'config');
          if (fs.existsSync(configPath)) {
            const config = fs.readFileSync(configPath, 'utf8');
            const urlMatch = config.match(/url = (.+)/);
            if (urlMatch) {
              url = urlMatch[1];
              // Extract repo name from URL
              const nameMatch = url.match(/\/([^\/]+)\.git$/);
              if (nameMatch) {
                name = nameMatch[1];
              }
            }
          }
        } catch (error) {
          logger.warn(`Failed to read git config for ${repoId}:`, error);
        }
      }

      return {
        id: repoId,
        name,
        url,
        localPath
      };
    } catch (error) {
      logger.error(`Failed to get repository info for ${repoId}:`, error);
      return null;
    }
  }
}
