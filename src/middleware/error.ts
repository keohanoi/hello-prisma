import { Context } from 'hono';
import { AuthError } from '../services/auth.service';
import { ValidationError } from '../utils/validation';
import { RateLimitError } from './rateLimit';
import { config } from '../config/env';
import { logger } from '../utils/logger';

export function errorHandler(err: Error, c: Context) {
  logger.error('Request error', { error: err, path: c.req.path });

  if (err instanceof AuthError) {
    return c.json({ error: err.message }, err.statusCode);
  }

  if (err instanceof ValidationError) {
    return c.json({ error: err.message }, 400);
  }

  if (err instanceof RateLimitError) {
    return c.json({ error: err.message }, 429);
  }

  const message = config.server.nodeEnv === 'production'
    ? 'Internal server error'
    : err.message;

  return c.json({ error: message }, 500);
}
