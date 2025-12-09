# Video Backend API Examples

## Quick Start

```bash
# Start the server
bun --hot src/index.ts
```

Server runs on `http://localhost:3000`

## 1. Register a User

```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "password123",
    "name": "Test User"
  }'
```

**Response:**
```json
{
  "token": "550e8400-e29b-41d4-a716-446655440000",
  "user": {
    "id": "cm4ww2q8q0000xpjh3g5z1234",
    "email": "test@example.com",
    "name": "Test User",
    "role": "USER",
    "createdAt": "2025-12-09T05:00:00.000Z"
  }
}
```

Save the `token` for subsequent requests!

## 2. Login (Existing User)

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "password123"
  }'
```

## 3. Upload a Video

```bash
# Replace YOUR_TOKEN with the token from registration/login
curl -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "video=@path/to/video.mp4" \
  -F "title=My Awesome Video" \
  -F "description=This is a test video" \
  -F "visibility=PUBLIC" \
  -F "tags=tutorial,demo,testing"
```

**Example with actual file:**
```bash
curl -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "video=@./videos/example.mp4" \
  -F "title=Example Video" \
  -F "visibility=PUBLIC"
```

**Response:**
```json
{
  "id": "cm4ww5x2y0001xpjh9k2m4567",
  "title": "My Awesome Video",
  "description": "This is a test video",
  "uploaderId": "cm4ww2q8q0000xpjh3g5z1234",
  "storageProvider": "LOCAL",
  "storagePath": "videos/originals/cm4ww5x2y0001xpjh9k2m4567/example.mp4",
  "originalFilename": "example.mp4",
  "fileSize": "12345678",
  "mimeType": "video/mp4",
  "processingStatus": "PENDING",
  "visibility": "PUBLIC",
  "createdAt": "2025-12-09T05:10:00.000Z"
}
```

Save the video `id` for streaming!

## 4. Get Video Details

```bash
curl http://localhost:3000/api/videos/VIDEO_ID
```

**Response includes thumbnails and variants:**
```json
{
  "id": "cm4ww5x2y0001xpjh9k2m4567",
  "title": "My Awesome Video",
  "processingStatus": "COMPLETED",
  "uploader": {
    "id": "cm4ww2q8q0000xpjh3g5z1234",
    "name": "Test User"
  },
  "tags": [
    { "id": "...", "name": "tutorial", "slug": "tutorial" },
    { "id": "...", "name": "demo", "slug": "demo" }
  ],
  "thumbnails": [
    {
      "id": "...",
      "storagePath": "videos/thumbnails/cm4ww5x2y.../thumb-0.jpg",
      "timeOffsetSeconds": 30.5
    }
  ],
  "variants": [
    {
      "id": "...",
      "quality": "720p",
      "fileSize": "5678901",
      "width": 1280,
      "height": 720
    }
  ]
}
```

## 5. Stream Video

### In Browser (HTML5 Video Player)

```html
<video controls width="800">
  <source src="http://localhost:3000/api/stream/VIDEO_ID" type="video/mp4">
  Your browser doesn't support video playback.
</video>
```

### With cURL (Download)

```bash
curl http://localhost:3000/api/stream/VIDEO_ID -o downloaded-video.mp4
```

### With Range Requests (Seeking)

```bash
# Get first 1MB
curl -H "Range: bytes=0-1048575" \
  http://localhost:3000/api/stream/VIDEO_ID \
  -o first-chunk.mp4
```

## 6. Search Videos

```bash
# Search all public videos
curl "http://localhost:3000/api/search?q=tutorial&page=1&limit=10"

# Search by tags
curl "http://localhost:3000/api/search?tags=demo,tutorial"

# Combine search and tags
curl "http://localhost:3000/api/search?q=awesome&tags=tutorial&limit=5"
```

**Response:**
```json
{
  "data": [
    {
      "id": "...",
      "title": "My Awesome Video",
      "tags": [...],
      "uploader": { "name": "Test User" },
      "thumbnails": [...]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

## 7. List All Videos

```bash
# Public videos only
curl "http://localhost:3000/api/videos?visibility=PUBLIC"

# Your own videos (requires auth)
curl "http://localhost:3000/api/videos?uploaderId=YOUR_USER_ID" \
  -H "Authorization: Bearer YOUR_TOKEN"

# With pagination
curl "http://localhost:3000/api/videos?page=2&limit=20"
```

## 8. Update Video

```bash
curl -X PATCH http://localhost:3000/api/videos/VIDEO_ID \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Updated Title",
    "description": "New description",
    "visibility": "UNLISTED"
  }'
```

## 9. Delete Video

```bash
curl -X DELETE http://localhost:3000/api/videos/VIDEO_ID \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response:**
```json
{ "success": true }
```

## 10. Logout

```bash
curl -X POST http://localhost:3000/auth/logout \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Video Processing Status

After upload, videos are processed asynchronously:

1. **PENDING** - Just uploaded
2. **PROCESSING** - Generating thumbnails and transcoding
3. **COMPLETED** - Ready to stream
4. **FAILED** - Processing error

Check status:
```bash
curl http://localhost:3000/api/videos/VIDEO_ID | jq '.processingStatus'
```

## Testing Video Upload Limits

```bash
# Try uploading a file that's too large (>500MB)
curl -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "video=@large-file.mp4" \
  -F "title=Too Large"
# Response: 400 Bad Request - "File too large (max 500MB)"

# Try invalid file type
curl -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "video=@document.pdf" \
  -F "title=Invalid"
# Response: 400 Bad Request - "Invalid MIME type"
```

## Rate Limiting

The API has rate limits:
- **Uploads**: 5 per 15 minutes
- **Other endpoints**: 100 requests per 15 minutes

If you exceed limits:
```json
{
  "error": "Rate limit exceeded. Try again in 180 seconds."
}
```

## Error Responses

### 400 Bad Request
```json
{ "error": "Missing required fields: video, title" }
```

### 401 Unauthorized
```json
{ "error": "Authorization header required" }
```

### 403 Forbidden
```json
{ "error": "Forbidden" }
```

### 404 Not Found
```json
{ "error": "Video not found" }
```

### 429 Rate Limited
```json
{ "error": "Rate limit exceeded. Try again in 120 seconds." }
```

## Complete Workflow Example

```bash
# 1. Register
TOKEN=$(curl -s -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"demo123","name":"Demo"}' \
  | jq -r '.token')

echo "Token: $TOKEN"

# 2. Upload video
VIDEO_ID=$(curl -s -X POST http://localhost:3000/api/upload \
  -H "Authorization: Bearer $TOKEN" \
  -F "video=@./videos/example.mp4" \
  -F "title=Demo Video" \
  -F "visibility=PUBLIC" \
  -F "tags=demo" \
  | jq -r '.id')

echo "Video ID: $VIDEO_ID"

# 3. Wait for processing (check status)
while true; do
  STATUS=$(curl -s http://localhost:3000/api/videos/$VIDEO_ID | jq -r '.processingStatus')
  echo "Status: $STATUS"
  if [ "$STATUS" = "COMPLETED" ]; then
    break
  fi
  sleep 5
done

# 4. Stream the video
echo "Stream URL: http://localhost:3000/api/stream/$VIDEO_ID"
```

## Using with Postman

1. **Register/Login**: POST request with JSON body
2. **Save token**: Copy from response
3. **Upload**:
   - Method: POST
   - URL: `http://localhost:3000/api/upload`
   - Headers: `Authorization: Bearer YOUR_TOKEN`
   - Body: form-data with `video` file and `title` text
4. **Stream**: GET request to `/api/stream/VIDEO_ID`

## Video Player Example (React)

```jsx
import { useState, useEffect } from 'react';

function VideoPlayer({ videoId }) {
  const [video, setVideo] = useState(null);

  useEffect(() => {
    fetch(`http://localhost:3000/api/videos/${videoId}`)
      .then(res => res.json())
      .then(setVideo);
  }, [videoId]);

  if (!video) return <div>Loading...</div>;

  return (
    <div>
      <h1>{video.title}</h1>
      <p>{video.description}</p>

      {video.processingStatus === 'COMPLETED' ? (
        <video controls width="800">
          <source
            src={`http://localhost:3000/api/stream/${videoId}`}
            type={video.mimeType}
          />
        </video>
      ) : (
        <p>Processing video... ({video.processingStatus})</p>
      )}

      <div>
        <h3>Tags:</h3>
        {video.tags.map(tag => (
          <span key={tag.id}>{tag.name}</span>
        ))}
      </div>
    </div>
  );
}
```
