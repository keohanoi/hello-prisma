import { Hono } from 'hono';
import { uploadVideo } from '../services/upload.service';
import { requireAuth } from '../middleware/auth';
import { honoUploadRateLimit } from '../middleware/rateLimit';
import { serializeForJson } from '../utils/json';

const upload = new Hono();

upload.post('/', requireAuth, honoUploadRateLimit, async (c) => {
  const user = c.get('user');
  const formData = await c.req.formData();

  const videoFile = formData.get('video') as File;
  const title = formData.get('title') as string;
  const description = formData.get('description') as string | undefined;
  const visibility = (formData.get('visibility') as any) || 'PRIVATE';
  const tagsStr = formData.get('tags') as string | undefined;
  const tags = tagsStr?.split(',').map(t => t.trim());

  if (!videoFile || !title) {
    return c.json({ error: 'Missing required fields: video, title' }, 400);
  }

  const video = await uploadVideo(
    { videoFile, title, description, visibility, tags },
    user.id
  );

  return c.json(serializeForJson(video), 201);
});

export default upload;
