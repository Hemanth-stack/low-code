import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Pool } from 'pg';
import { RedisClientType } from 'redis';
import { z } from 'zod';

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
});

const signinSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export class AuthController {
  constructor(private pool: Pool, private redis: RedisClientType) {}

  async signup(req: Request, res: Response) {
    try {
      const { email, password, name } = signupSchema.parse(req.body);
      
      // Check if user exists
      const existingUser = await this.pool.query(
        'SELECT id FROM users WHERE email = $1',
        [email]
      );
      
      if (existingUser.rows.length > 0) {
        return res.status(409).json({ error: 'User already exists' });
      }
      
      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12);
      
      // Create user
      const result = await this.pool.query(
        'INSERT INTO users (email, password_hash, name, created_at) VALUES ($1, $2, $3, NOW()) RETURNING id, email, name',
        [email, hashedPassword, name]
      );
      
      const user = result.rows[0];
      
      // Generate tokens
      const accessToken = this.generateAccessToken(user.id);
      const refreshToken = this.generateRefreshToken(user.id);
      
      // Store refresh token in Redis
      await this.redis.setEx(`refresh_token:${user.id}`, 7 * 24 * 60 * 60, refreshToken);
      
      // Set cookies
      res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000, // 15 minutes
      });
      
      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });
      
      res.status(201).json({
        user: { id: user.id, email: user.email, name: user.name },
        message: 'User created successfully'
      });
    } catch (error) {
      console.error('Signup error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Invalid input data', details: error.errors });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async signin(req: Request, res: Response) {
    try {
      const { email, password } = signinSchema.parse(req.body);
      
      // Find user
      const result = await this.pool.query(
        'SELECT id, email, name, password_hash FROM users WHERE email = $1',
        [email]
      );
      
      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      
      const user = result.rows[0];
      
      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password_hash);
      if (!isValidPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      
      // Generate tokens
      const accessToken = this.generateAccessToken(user.id);
      const refreshToken = this.generateRefreshToken(user.id);
      
      // Store refresh token in Redis
      await this.redis.setEx(`refresh_token:${user.id}`, 7 * 24 * 60 * 60, refreshToken);
      
      // Set cookies
      res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000,
      });
      
      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      
      res.json({
        user: { id: user.id, email: user.email, name: user.name },
        message: 'Signed in successfully'
      });
    } catch (error) {
      console.error('Signin error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Invalid input data' });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async signout(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.id;
      
      if (userId) {
        await this.redis.del(`refresh_token:${userId}`);
      }
      
      res.clearCookie('accessToken');
      res.clearCookie('refreshToken');
      
      res.json({ message: 'Signed out successfully' });
    } catch (error) {
      console.error('Signout error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async refresh(req: Request, res: Response) {
    try {
      const { refreshToken } = req.cookies;
      
      if (!refreshToken) {
        return res.status(401).json({ error: 'No refresh token provided' });
      }
      
      const decoded = jwt.verify(refreshToken, process.env.JWT_SECRET || 'default-secret') as any;
      const userId = decoded.userId;
      
      // Check if refresh token exists in Redis
      const storedToken = await this.redis.get(`refresh_token:${userId}`);
      if (storedToken !== refreshToken) {
        return res.status(401).json({ error: 'Invalid refresh token' });
      }
      
      // Generate new access token
      const newAccessToken = this.generateAccessToken(userId);
      
      res.cookie('accessToken', newAccessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000,
      });
      
      res.json({ message: 'Token refreshed successfully' });
    } catch (error) {
      console.error('Refresh error:', error);
      res.status(401).json({ error: 'Invalid refresh token' });
    }
  }

  private generateAccessToken(userId: string): string {
    return jwt.sign(
      { userId, type: 'access' },
      process.env.JWT_SECRET || 'default-secret',
      { expiresIn: '15m' }
    );
  }

  private generateRefreshToken(userId: string): string {
    return jwt.sign(
      { userId, type: 'refresh' },
      process.env.JWT_SECRET || 'default-secret',
      { expiresIn: '7d' }
    );
  }
}
