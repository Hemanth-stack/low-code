import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import fs from 'fs-extra';
import path from 'path';
import archiver from 'archiver';
import unzipper from 'unzipper';
import chokidar from 'chokidar';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const PORT = process.env.PORT || 3002;

// Storage paths
const STORAGE_PATH = process.env.STORAGE_PATH || './storage';
const WORKSPACE_PATH = process.env.WORKSPACE_PATH || './workspace';

// Ensure directories exist
fs.ensureDirSync(STORAGE_PATH);
fs.ensureDirSync(WORKSPACE_PATH);

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  credentials: true,
}));

app.use(rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Higher limit for file operations
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// File upload configuration
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const projectId = req.params.projectId || 'default';
      const uploadPath = path.join(WORKSPACE_PATH, projectId);
      fs.ensureDirSync(uploadPath);
      cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
      cb(null, file.originalname);
    },
  }),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
  },
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    service: 'adorable-filesystem-server', 
    timestamp: new Date().toISOString(),
    storage: STORAGE_PATH,
    workspace: WORKSPACE_PATH,
  });
});

// File operations
app.get('/files/:projectId', async (req, res) => {
  try {
    const { projectId } = req.params;
    const projectPath = path.join(WORKSPACE_PATH, projectId);
    
    if (!await fs.pathExists(projectPath)) {
      return res.status(404).json({ error: 'Project not found' });
    }
    
    const files = await getFileTree(projectPath);
    res.json({ files });
  } catch (error) {
    console.error('Error listing files:', error);
    res.status(500).json({ error: 'Failed to list files' });
  }
});

app.get('/files/:projectId/*', async (req, res) => {
  try {
    const { projectId } = req.params;
    const filePath = req.params[0];
    const fullPath = path.join(WORKSPACE_PATH, projectId, filePath);
    
    if (!await fs.pathExists(fullPath)) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    const stats = await fs.stat(fullPath);
    if (stats.isDirectory()) {
      const files = await getFileTree(fullPath);
      return res.json({ files });
    }
    
    const content = await fs.readFile(fullPath, 'utf8');
    res.json({ content, path: filePath });
  } catch (error) {
    console.error('Error reading file:', error);
    res.status(500).json({ error: 'Failed to read file' });
  }
});

app.post('/files/:projectId/*', async (req, res) => {
  try {
    const { projectId } = req.params;
    const filePath = req.params[0];
    const { content } = req.body;
    const fullPath = path.join(WORKSPACE_PATH, projectId, filePath);
    
    // Ensure directory exists
    await fs.ensureDir(path.dirname(fullPath));
    
    await fs.writeFile(fullPath, content, 'utf8');
    res.json({ message: 'File saved successfully', path: filePath });
  } catch (error) {
    console.error('Error writing file:', error);
    res.status(500).json({ error: 'Failed to save file' });
  }
});

app.delete('/files/:projectId/*', async (req, res) => {
  try {
    const { projectId } = req.params;
    const filePath = req.params[0];
    const fullPath = path.join(WORKSPACE_PATH, projectId, filePath);
    
    if (!await fs.pathExists(fullPath)) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    await fs.remove(fullPath);
    res.json({ message: 'File deleted successfully', path: filePath });
  } catch (error) {
    console.error('Error deleting file:', error);
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

// File upload
app.post('/upload/:projectId', upload.array('files'), async (req, res) => {
  try {
    const { projectId } = req.params;
    const files = req.files as Express.Multer.File[];
    
    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }
    
    const uploadedFiles = files.map(file => ({
      originalName: file.originalname,
      filename: file.filename,
      size: file.size,
      path: path.relative(WORKSPACE_PATH, file.path),
    }));
    
    res.json({ 
      message: 'Files uploaded successfully', 
      files: uploadedFiles 
    });
  } catch (error) {
    console.error('Error uploading files:', error);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// Project operations
app.post('/projects/:projectId/create', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { template = 'empty' } = req.body;
    const projectPath = path.join(WORKSPACE_PATH, projectId);
    
    if (await fs.pathExists(projectPath)) {
      return res.status(409).json({ error: 'Project already exists' });
    }
    
    await fs.ensureDir(projectPath);
    
    // Create basic project structure based on template
    switch (template) {
      case 'nextjs':
        await createNextJSTemplate(projectPath);
        break;
      case 'react':
        await createReactTemplate(projectPath);
        break;
      default:
        await fs.writeFile(path.join(projectPath, 'README.md'), `# ${projectId}\n\nProject created on ${new Date().toISOString()}\n`);
    }
    
    res.json({ 
      message: 'Project created successfully', 
      projectId,
      template 
    });
  } catch (error) {
    console.error('Error creating project:', error);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

app.delete('/projects/:projectId', async (req, res) => {
  try {
    const { projectId } = req.params;
    const projectPath = path.join(WORKSPACE_PATH, projectId);
    
    if (!await fs.pathExists(projectPath)) {
      return res.status(404).json({ error: 'Project not found' });
    }
    
    await fs.remove(projectPath);
    res.json({ message: 'Project deleted successfully', projectId });
  } catch (error) {
    console.error('Error deleting project:', error);
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

// Utility functions
async function getFileTree(dirPath: string, relativePath = ''): Promise<any[]> {
  const items = await fs.readdir(dirPath);
  const tree = [];
  
  for (const item of items) {
    const itemPath = path.join(dirPath, item);
    const stats = await fs.stat(itemPath);
    const relativeName = path.join(relativePath, item);
    
    if (stats.isDirectory()) {
      const children = await getFileTree(itemPath, relativeName);
      tree.push({
        name: item,
        type: 'directory',
        path: relativeName,
        children,
      });
    } else {
      tree.push({
        name: item,
        type: 'file',
        path: relativeName,
        size: stats.size,
        modified: stats.mtime,
      });
    }
  }
  
  return tree;
}

async function createNextJSTemplate(projectPath: string) {
  const packageJson = {
    name: path.basename(projectPath),
    version: "0.1.0",
    private: true,
    scripts: {
      dev: "next dev",
      build: "next build",
      start: "next start",
      lint: "next lint"
    },
    dependencies: {
      react: "^18.2.0",
      "react-dom": "^18.2.0",
      next: "14.0.0"
    },
    devDependencies: {
      "@types/node": "^20.0.0",
      "@types/react": "^18.0.0",
      "@types/react-dom": "^18.0.0",
      eslint: "^8.0.0",
      "eslint-config-next": "14.0.0",
      typescript: "^5.0.0"
    }
  };
  
  await fs.writeJson(path.join(projectPath, 'package.json'), packageJson, { spaces: 2 });
  await fs.writeFile(path.join(projectPath, 'README.md'), `# ${path.basename(projectPath)}\n\nA Next.js application created with Adorable.\n`);
  
  // Create basic app structure
  await fs.ensureDir(path.join(projectPath, 'app'));
  await fs.writeFile(path.join(projectPath, 'app/page.tsx'), `export default function Home() {
  return (
    <main>
      <h1>Welcome to ${path.basename(projectPath)}</h1>
      <p>Your Next.js app is ready!</p>
    </main>
  );
}
`);
  
  await fs.writeFile(path.join(projectPath, 'app/layout.tsx'), `import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: '${path.basename(projectPath)}',
  description: 'Created with Adorable',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
`);
}

async function createReactTemplate(projectPath: string) {
  const packageJson = {
    name: path.basename(projectPath),
    version: "0.1.0",
    private: true,
    scripts: {
      start: "react-scripts start",
      build: "react-scripts build",
      test: "react-scripts test",
      eject: "react-scripts eject"
    },
    dependencies: {
      react: "^18.2.0",
      "react-dom": "^18.2.0",
      "react-scripts": "5.0.1"
    },
    devDependencies: {
      "@types/node": "^20.0.0",
      "@types/react": "^18.0.0",
      "@types/react-dom": "^18.0.0",
      typescript: "^5.0.0"
    }
  };
  
  await fs.writeJson(path.join(projectPath, 'package.json'), packageJson, { spaces: 2 });
  await fs.ensureDir(path.join(projectPath, 'src'));
  await fs.writeFile(path.join(projectPath, 'src/App.tsx'), `function App() {
  return (
    <div>
      <h1>Welcome to ${path.basename(projectPath)}</h1>
      <p>Your React app is ready!</p>
    </div>
  );
}

export default App;
`);
}

// Start server
app.listen(PORT, () => {
  console.log(`🗂️  Adorable Filesystem Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`📁 Storage: ${STORAGE_PATH}`);
  console.log(`🏗️  Workspace: ${WORKSPACE_PATH}`);
});

export default app;
