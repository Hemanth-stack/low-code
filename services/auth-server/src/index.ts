import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import RedisStore from 'connect-redis';
import { createClient } from 'redis';
import { Pool } from 'pg';
import { AuthController } from './controllers/auth.controller';
import { UserController } from './controllers/user.controller';
import { SessionController } from './controllers/session.controller';
import { authMiddleware } from './middleware/auth.middleware';
import { errorHandler } from './middleware/error.middleware';

const app = express();
const PORT = process.env.PORT || 3001;

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Redis connection
const redisClient = createClient({
  url: process.env.REDIS_URL,
});

redisClient.connect().catch(console.error);

// Middleware
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      connectSrc: ["'self'", process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"],
    },
  },
}));

app.use(cors({
  origin: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  credentials: true,
}));

app.use(rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Session configuration
app.use(session({
  store: new RedisStore({ client: redisClient }),
  secret: process.env.SESSION_SECRET || 'adorable-local-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  },
}));

// Initialize controllers
const authController = new AuthController(pool, redisClient);
const userController = new UserController(pool);
const sessionController = new SessionController(pool, redisClient);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'adorable-auth-server', timestamp: new Date().toISOString() });
});

// Auth routes
app.post('/auth/signup', authController.signup.bind(authController));
app.post('/auth/signin', authController.signin.bind(authController));
app.post('/auth/signout', authController.signout.bind(authController));
app.post('/auth/refresh', authController.refresh.bind(authController));

// User routes
app.get('/user/profile', authMiddleware, userController.getProfile.bind(userController));
app.put('/user/profile', authMiddleware, userController.updateProfile.bind(userController));
app.get('/user/apps', authMiddleware, userController.getApps.bind(userController));

// Session routes
app.get('/session', sessionController.getSession.bind(sessionController));
app.post('/session/create', sessionController.createSession.bind(sessionController));
app.delete('/session/:id', authMiddleware, sessionController.deleteSession.bind(sessionController));

// Error handling
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  console.log(`🔐 Adorable Auth Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
});

export default app;
