import { Hono } from 'hono';
import { searchVideos } from '../services/video.service';
import { honoApiRateLimit } from '../middleware/rateLimit';
import { serializeForJson } from '../utils/json';

const search = new Hono();

search.use('*', honoApiRateLimit);

search.get('/', async (c) => {
  const result = await searchVideos({
    q: c.req.query('q'),
    tags: c.req.query('tags'),
    visibility: 'PUBLIC',
    page: parseInt(c.req.query('page') || '1'),
    limit: parseInt(c.req.query('limit') || '20'),
  });

  return c.json(serializeForJson(result));
});

export default search;
