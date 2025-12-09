import { Hono } from 'hono';
import { getVideoById } from '../services/video.service';
import { canAccessVideo } from '../middleware/auth';
import { getCurrentUser } from '../services/auth.service';
import { getStorageProvider } from '../services/storage/storage.factory';
import { parseRangeHeader } from '../utils/validation';

const stream = new Hono();
const storage = getStorageProvider();

stream.get('/:id', async (c) => {
  const id = c.req.param('id');
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  const currentUser = token ? await getCurrentUser(token) : null;

  const video = await getVideoById(id, false);

  if (!video) {
    return c.text('Video not found', 404);
  }

  if (!canAccessVideo(video, currentUser?.id)) {
    return c.text('Forbidden', 403);
  }

  const rangeHeader = c.req.header('Range');
  const { start, end, total } = parseRangeHeader(rangeHeader, video.fileSize);

  const videoStream = await storage.getReadStream(video.storagePath, { start, end });

  return new Response(videoStream, {
    status: rangeHeader ? 206 : 200,
    headers: {
      'Content-Type': video.mimeType,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
    },
  });
});

export default stream;
