# Quick Start Guide

## Get Up and Running in 60 Seconds

### 1. Start the Server

```bash
bun --hot src/index.ts
```

Expected output:
```
🚀 Video Backend Server Running
   Local:   http://localhost:3000
```

### 2. Test Video Upload

In a new terminal:

```bash
# Automated test (uploads your video file)
bun test-upload.ts
```

Or use the shell script:

```bash
./quick-test.sh
```

That's it! The script will:
- ✅ Register a test user
- ✅ Upload your video (`./videos/If You Eat Meat You Should Know This.mp4`)
- ✅ Process thumbnails and transcode to 720p, 480p, 360p
- ✅ Verify streaming works
- ✅ Show you the stream URL

## What You Can Do Now

### Stream the Video

Once upload completes, you'll get a stream URL like:
```
http://localhost:3000/api/stream/cm4ww5x2y0001xpjh9k2m4567
```

Open it in your browser or use in an HTML5 video player:

```html
<video controls>
  <source src="http://localhost:3000/api/stream/VIDEO_ID" type="video/mp4">
</video>
```

### Browse with Prisma Studio

```bash
bun prisma studio
```

Opens http://localhost:5555 - browse all your videos, users, thumbnails, etc.

### Search Videos

```bash
curl "http://localhost:3000/api/search?q=meat"
```

### Manual Upload (curl)

```bash
# 1. Register
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"pass123","name":"My Name"}'

# Save the token from response

# 2. Upload
curl -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "video=@./path/to/video.mp4" \
  -F "title=My Video" \
  -F "visibility=PUBLIC"

# 3. Stream
# Open http://localhost:3000/api/stream/VIDEO_ID in browser
```

## File Locations

- **Server**: `src/index.ts`
- **Database**: `dev.db` (SQLite)
- **Videos**: `storage/videos/originals/`
- **Processed**: `storage/videos/processed/`
- **Thumbnails**: `storage/videos/thumbnails/`
- **Config**: `.env`

## Common Commands

```bash
# Start server (with hot reload)
bun --hot src/index.ts

# Run test
bun test-upload.ts

# View database
bun prisma studio

# Reset database
bun prisma migrate reset --force

# Generate Prisma client (after schema changes)
bun prisma generate

# Check logs
# Server outputs JSON logs to stdout
```

## API Endpoints

Full list at http://localhost:3000 (when running):

- `POST /auth/register` - Create account
- `POST /auth/login` - Login
- `POST /api/upload` - Upload video
- `GET /api/videos` - List videos
- `GET /api/stream/:id` - Stream video
- `GET /api/search` - Search videos

See `API_EXAMPLES.md` for detailed examples.

## Troubleshooting

### Server won't start
- Check port 3000 is free: `lsof -i :3000`
- Check database exists: `ls dev.db`

### Video upload fails
- Check video file exists: `ls "./videos/If You Eat Meat You Should Know This.mp4"`
- Check file size < 500MB
- Check you have space in `./storage/`

### Processing stuck
- Check FFmpeg installed: `ffmpeg -version`
- Check server logs for errors
- Check `./storage/temp/` has space

### FFmpeg not available
```bash
brew install ffmpeg
```

## Next Steps

1. Read `API_EXAMPLES.md` for all API endpoints
2. Read `TESTING.md` for detailed testing guide
3. Read `IMPLEMENTATION_SUMMARY.md` for architecture details
4. Customize `.env` for your needs
5. Start building your video app!

## Need Help?

- Check the logs (JSON format)
- View database: `bun prisma studio`
- Read the docs in this folder
- Check storage directory: `tree storage/`

---

**That's it! You now have a working video backend.** 🎉
