import { config, validateConfig } from "./config/env";
import {
  handleCorsPreflightRequest,
  addCorsHeaders,
} from "./middleware/cors";
import { apiRateLimit, uploadRateLimit, RateLimitError } from "./middleware/rateLimit";
import { requireAuth, getAuthToken, canAccessVideo, canModifyVideo } from "./middleware/auth";
import * as authService from "./services/auth.service";
import { AuthError } from "./services/auth.service";
import { uploadVideo } from "./services/upload.service";
import { getVideoById, searchVideos, updateVideo, deleteVideo } from "./services/video.service";
import { ValidationError, parseRangeHeader } from "./utils/validation";
import { getStorageProvider } from "./services/storage/storage.factory";
import { logger } from "./utils/logger";
import { ffmpegService } from "./services/processing/ffmpeg.service";
import { jsonResponse } from "./utils/json";

// Validate configuration on startup
validateConfig();

const storage = getStorageProvider();

// Check FFmpeg availability
ffmpegService.checkFFmpegAvailable().then((available) => {
  if (!available) {
    logger.warn("FFmpeg not available. Video processing will fail.");
  } else {
    logger.info("FFmpeg is available");
  }
});

const server = Bun.serve({
  port: config.server.port,
  hostname: config.server.host,

  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    // CORS preflight
    if (request.method === "OPTIONS") {
      return handleCorsPreflightRequest(request);
    }

    try {
      let response: Response;

      // Auth routes
      if (url.pathname === "/auth/register" && request.method === "POST") {
        const body = await request.json();
        const result = await authService.register(body);
        response = jsonResponse(result);
      } else if (
        url.pathname === "/auth/login" &&
        request.method === "POST"
      ) {
        const body = await request.json();
        const result = await authService.login(body);
        response = jsonResponse(result);
      } else if (
        url.pathname === "/auth/logout" &&
        request.method === "POST"
      ) {
        const token = getAuthToken(request);
        if (token) {
          await authService.logout(token);
        }
        response = jsonResponse({ success: true });
      } else if (url.pathname === "/auth/me" && request.method === "GET") {
        const user = await requireAuth(request);
        response = jsonResponse({ user });
      }
      // Upload route
      else if (
        url.pathname === "/api/upload" &&
        request.method === "POST"
      ) {
        await uploadRateLimit(request);
        const user = await requireAuth(request);

        const formData = await request.formData();
        const videoFile = formData.get("video") as File;
        const title = formData.get("title") as string;
        const description = formData.get("description") as string | undefined;
        const visibility = (formData.get("visibility") as
          | "PUBLIC"
          | "UNLISTED"
          | "PRIVATE") || "PRIVATE";
        const tagsStr = formData.get("tags") as string | undefined;
        const tags = tagsStr?.split(",").map((t) => t.trim());

        if (!videoFile || !title) {
          response = jsonResponse(
            { error: "Missing required fields: video, title" },
            { status: 400 }
          );
        } else {
          const video = await uploadVideo(
            {
              videoFile,
              title,
              description,
              visibility,
              tags,
            },
            user.id
          );

          response = jsonResponse(video, { status: 201 });
        }
      }
      // Video streaming
      else if (url.pathname.match(/^\/api\/stream\/[^/]+$/)) {
        const videoId = url.pathname.split("/")[3]!;
        const token = getAuthToken(request);
        const currentUser = token
          ? await authService.getCurrentUser(token)
          : null;

        const video = await getVideoById(videoId, false);

        if (!video) {
          response = new Response("Video not found", { status: 404 });
        } else if (!canAccessVideo(video, currentUser?.id)) {
          response = new Response("Forbidden", { status: 403 });
        } else {
          // Parse range header
          const rangeHeader = request.headers.get("Range");
          const { start, end, total } = parseRangeHeader(
            rangeHeader,
            video.fileSize
          );

          // Get stream from storage
          const stream = await storage.getReadStream(video.storagePath, {
            start,
            end,
          });

          response = new Response(stream, {
            status: rangeHeader ? 206 : 200,
            headers: {
              "Content-Type": video.mimeType,
              "Content-Range": `bytes ${start}-${end}/${total}`,
              "Content-Length": String(end - start + 1),
              "Accept-Ranges": "bytes",
              "Cache-Control": "public, max-age=3600",
            },
          });
        }
      }
      // Get videos list
      else if (url.pathname === "/api/videos" && request.method === "GET") {
        await apiRateLimit(request);

        const q = url.searchParams.get("q") || undefined;
        const tags = url.searchParams.get("tags") || undefined;
        const uploaderId = url.searchParams.get("uploaderId") || undefined;
        const visibility = url.searchParams.get("visibility") as
          | "PUBLIC"
          | "UNLISTED"
          | "PRIVATE"
          | undefined;
        const page = parseInt(url.searchParams.get("page") || "1");
        const limit = parseInt(url.searchParams.get("limit") || "20");

        const result = await searchVideos({
          q,
          tags,
          uploaderId,
          visibility,
          page,
          limit,
        });

        response = jsonResponse(result);
      }
      // Get single video
      else if (
        url.pathname.match(/^\/api\/videos\/[^/]+$/) &&
        request.method === "GET"
      ) {
        await apiRateLimit(request);

        const videoId = url.pathname.split("/")[3]!;
        const token = getAuthToken(request);
        const currentUser = token
          ? await authService.getCurrentUser(token)
          : null;

        const video = await getVideoById(videoId);

        if (!video) {
          response = jsonResponse({ error: "Video not found" }, { status: 404 });
        } else if (!canAccessVideo(video, currentUser?.id)) {
          response = jsonResponse({ error: "Forbidden" }, { status: 403 });
        } else {
          response = jsonResponse(video);
        }
      }
      // Update video
      else if (
        url.pathname.match(/^\/api\/videos\/[^/]+$/) &&
        request.method === "PATCH"
      ) {
        await apiRateLimit(request);
        const user = await requireAuth(request);

        const videoId = url.pathname.split("/")[3]!;
        const video = await getVideoById(videoId, false);

        if (!video) {
          response = jsonResponse({ error: "Video not found" }, { status: 404 });
        } else if (!canModifyVideo(video, user)) {
          response = jsonResponse({ error: "Forbidden" }, { status: 403 });
        } else {
          const body = await request.json();
          const updated = await updateVideo(videoId, body);
          response = jsonResponse(updated);
        }
      }
      // Delete video
      else if (
        url.pathname.match(/^\/api\/videos\/[^/]+$/) &&
        request.method === "DELETE"
      ) {
        await apiRateLimit(request);
        const user = await requireAuth(request);

        const videoId = url.pathname.split("/")[3]!;
        const video = await getVideoById(videoId, false);

        if (!video) {
          response = jsonResponse({ error: "Video not found" }, { status: 404 });
        } else if (!canModifyVideo(video, user)) {
          response = jsonResponse({ error: "Forbidden" }, { status: 403 });
        } else {
          await deleteVideo(videoId);
          response = jsonResponse({ success: true });
        }
      }
      // Search endpoint
      else if (url.pathname === "/api/search" && request.method === "GET") {
        await apiRateLimit(request);

        const q = url.searchParams.get("q") || undefined;
        const tags = url.searchParams.get("tags") || undefined;
        const page = parseInt(url.searchParams.get("page") || "1");
        const limit = parseInt(url.searchParams.get("limit") || "20");

        const result = await searchVideos({
          q,
          tags,
          visibility: "PUBLIC",
          page,
          limit,
        });

        response = jsonResponse(result);
      }
      // Not found
      else {
        response = jsonResponse(
          { error: "Not found" },
          { status: 404 }
        );
      }

      // Add CORS headers
      return addCorsHeaders(response, origin);
    } catch (error) {
      logger.error("Request error", { error, path: url.pathname });

      // Handle different error types
      if (error instanceof AuthError) {
        return addCorsHeaders(
          jsonResponse({ error: error.message }, { status: error.statusCode }),
          origin
        );
      }

      if (error instanceof ValidationError) {
        return addCorsHeaders(
          jsonResponse({ error: error.message }, { status: 400 }),
          origin
        );
      }

      if (error instanceof RateLimitError) {
        return addCorsHeaders(
          jsonResponse({ error: error.message }, { status: 429 }),
          origin
        );
      }

      // Generic error
      return addCorsHeaders(
        jsonResponse(
          {
            error:
              config.server.nodeEnv === "production"
                ? "Internal server error"
                : error instanceof Error
                ? error.message
                : "Unknown error",
          },
          { status: 500 }
        ),
        origin
      );
    }
  },

  development: {
    hmr: config.server.nodeEnv === "development",
  },
});

logger.info("Server started", {
  port: server.port,
  host: server.hostname,
  env: config.server.nodeEnv,
});

console.log(`\n🚀 Video Backend Server Running`);
console.log(`   Local:   http://localhost:${server.port}`);
console.log(`   Network: http://${server.hostname}:${server.port}`);
console.log(`\nEnvironment: ${config.server.nodeEnv}`);
console.log(`Storage: ${config.storage.provider}\n`);