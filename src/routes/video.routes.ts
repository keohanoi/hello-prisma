import { Hono } from 'hono';
import { getVideoById, searchVideos, updateVideo, deleteVideo } from '../services/video.service';
import { requireAuth } from '../middleware/auth';
import { honoApiRateLimit } from '../middleware/rateLimit';
import { canAccessVideo, canModifyVideo } from '../middleware/auth';
import { getCurrentUser } from '../services/auth.service';
import { serializeForJson } from '../utils/json';

const videos = new Hono();

// Apply rate limiting to all routes
videos.use('*', honoApiRateLimit);

// List/search videos
videos.get('/', async (c) => {
  const query = {
    q: c.req.query('q'),
    tags: c.req.query('tags'),
    uploaderId: c.req.query('uploaderId'),
    visibility: c.req.query('visibility') as any,
    page: parseInt(c.req.query('page') || '1'),
    limit: parseInt(c.req.query('limit') || '20'),
  };

  const result = await searchVideos(query);
  return c.json(serializeForJson(result));
});

// Get single video
videos.get('/:id', async (c) => {
  const id = c.req.param('id');
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  const currentUser = token ? await getCurrentUser(token) : null;

  const video = await getVideoById(id);

  if (!video) {
    return c.json({ error: 'Video not found' }, 404);
  }

  if (!canAccessVideo(video, currentUser?.id)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  return c.json(serializeForJson(video));
});

// Update video
videos.patch('/:id', requireAuth, async (c) => {
  const id = c.req.param('id');
  const user = c.get('user');
  const video = await getVideoById(id, false);

  if (!video) {
    return c.json({ error: 'Video not found' }, 404);
  }

  if (!canModifyVideo(video, user)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const body = await c.req.json();
  const updated = await updateVideo(id, body);
  return c.json(serializeForJson(updated));
});

// Delete video
videos.delete('/:id', requireAuth, async (c) => {
  const id = c.req.param('id');
  const user = c.get('user');
  const video = await getVideoById(id, false);

  if (!video) {
    return c.json({ error: 'Video not found' }, 404);
  }

  if (!canModifyVideo(video, user)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await deleteVideo(id);
  return c.json({ success: true });
});

export default videos;
