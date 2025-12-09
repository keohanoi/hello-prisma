import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger as honoLogger } from 'hono/logger';
import authRoutes from './routes/auth.routes';
import videoRoutes from './routes/video.routes';
import uploadRoutes from './routes/upload.routes';
import streamRoutes from './routes/stream.routes';
import searchRoutes from './routes/search.routes';
import { errorHandler } from './middleware/error';
import { config } from './config/env';

const app = new Hono();

// Global middleware
app.use('*', honoLogger());
app.use('*', cors({
  origin: config.cors.allowedOrigins.includes('*')
    ? '*'
    : config.cors.allowedOrigins,
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// Routes
app.route('/auth', authRoutes);
app.route('/api/videos', videoRoutes);
app.route('/api/upload', uploadRoutes);
app.route('/api/stream', streamRoutes);
app.route('/api/search', searchRoutes);

// Error handling
app.onError(errorHandler);

export default app;
