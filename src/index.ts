import app from './app';
import { config, validateConfig } from './config/env';
import { logger } from './utils/logger';
import { ffmpegService } from './services/processing/ffmpeg.service';
import { getStorageProvider } from './services/storage/storage.factory';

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
  fetch: app.fetch,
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
