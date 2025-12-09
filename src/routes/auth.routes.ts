import { Hono } from 'hono';
import * as authService from '../services/auth.service';
import { requireAuth } from '../middleware/auth';
import { serializeForJson } from '../utils/json';

const auth = new Hono();

auth.post('/register', async (c) => {
  const body = await c.req.json();
  const result = await authService.register(body);
  return c.json(serializeForJson(result));
});

auth.post('/login', async (c) => {
  const body = await c.req.json();
  const result = await authService.login(body);
  return c.json(serializeForJson(result));
});

auth.post('/logout', async (c) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  if (token) {
    await authService.logout(token);
  }
  return c.json({ success: true });
});

auth.get('/me', requireAuth, async (c) => {
  const user = c.get('user');
  return c.json({ user });
});

export default auth;
