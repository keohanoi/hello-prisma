export const config = {
  // Database
  database: {
    url: process.env.DATABASE_URL || "file:./dev.db",
  },

  // Storage
  storage: {
    provider: (process.env.STORAGE_PROVIDER || "LOCAL") as
      | "LOCAL"
      | "S3"
      | "R2",
    localPath: process.env.LOCAL_STORAGE_PATH || "./storage",
    s3: {
      bucket: process.env.S3_BUCKET || "",
      region: process.env.S3_REGION || "",
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
      endpoint: process.env.S3_ENDPOINT || "",
    },
  },

  // Video Processing
  video: {
    maxUploadSizeMB: parseInt(process.env.MAX_UPLOAD_SIZE_MB || "500"),
    allowedFormats:
      process.env.ALLOWED_VIDEO_FORMATS?.split(",") ||
      ["video/mp4", "video/quicktime", "video/x-msvideo", "video/webm"],
    transcodeQualities:
      process.env.TRANSCODE_QUALITIES?.split(",") ||
      ["720p", "480p", "360p"],
    thumbnailCount: parseInt(process.env.THUMBNAIL_COUNT || "3"),
    ffmpegPath: process.env.FFMPEG_PATH || "ffmpeg",
    ffprobePath: process.env.FFPROBE_PATH || "ffprobe",
  },

  // Server
  server: {
    port: parseInt(process.env.PORT || "3000"),
    host: process.env.HOST || "0.0.0.0",
    nodeEnv: process.env.NODE_ENV || "development",
  },

  // Authentication
  auth: {
    jwtSecret:
      process.env.JWT_SECRET ||
      "change-this-to-a-secure-random-string-in-production",
    sessionDurationHours: parseInt(
      process.env.SESSION_DURATION_HOURS || "168"
    ),
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100"),
    uploadMax: parseInt(process.env.UPLOAD_RATE_LIMIT_MAX || "5"),
  },

  // CORS
  cors: {
    allowedOrigins:
      process.env.ALLOWED_ORIGINS?.split(",") || ["*"],
  },
};

export function validateConfig(): void {
  if (config.server.nodeEnv === "production") {
    if (config.auth.jwtSecret.includes("change-this")) {
      throw new Error(
        "JWT_SECRET must be changed in production environment"
      );
    }

    if (config.storage.provider !== "LOCAL") {
      const s3Config = config.storage.s3;
      if (
        !s3Config.bucket ||
        !s3Config.region ||
        !s3Config.accessKeyId ||
        !s3Config.secretAccessKey
      ) {
        throw new Error(
          "S3/R2 credentials required when STORAGE_PROVIDER is not LOCAL"
        );
      }
    }
  }
}
