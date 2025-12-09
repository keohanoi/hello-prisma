import { join } from "path";
import type {
  VideoProcessingJob,
  Video,
  JobType,
} from "../../../generated/prisma/client";
import { ffmpegService } from "./ffmpeg.service";
import { getStorageProvider } from "../storage/storage.factory";
import { prisma } from "../../../lib/prisma";
import { logger } from "../../utils/logger";
import { config } from "../../config/env";

const storage = getStorageProvider();

interface JobWithVideo extends VideoProcessingJob {
  video: Video;
}

export async function processJob(job: JobWithVideo): Promise<void> {
  switch (job.jobType) {
    case "THUMBNAIL_GENERATION":
      await generateThumbnails(job);
      break;
    case "TRANSCODE_720P":
      await transcodeVideo(job, "720p");
      break;
    case "TRANSCODE_480P":
      await transcodeVideo(job, "480p");
      break;
    case "TRANSCODE_360P":
      await transcodeVideo(job, "360p");
      break;
    case "TRANSCODE_1080P":
      await transcodeVideo(job, "1080p");
      break;
    default:
      throw new Error(`Unknown job type: ${job.jobType}`);
  }
}

async function generateThumbnails(job: JobWithVideo): Promise<void> {
  const video = job.video;

  // Download video to temp location
  const tempInput = join(
    config.storage.localPath,
    "temp",
    `${job.id}-input.mp4`
  );

  const videoBlob = await storage.download(video.storagePath);
  await Bun.write(tempInput, videoBlob);

  try {
    // Extract metadata to get duration
    const metadata = await ffmpegService.extractMetadata(tempInput);

    // Generate thumbnails at different positions
    const thumbnailCount = config.video.thumbnailCount;
    const positions = [];

    for (let i = 0; i < thumbnailCount; i++) {
      const position = (metadata.duration / (thumbnailCount + 1)) * (i + 1);
      positions.push(position);
    }

    // Generate each thumbnail
    for (let i = 0; i < positions.length; i++) {
      const position = positions[i]!;
      const tempOutput = join(
        config.storage.localPath,
        "temp",
        `${job.id}-thumb-${i}.jpg`
      );

      await ffmpegService.generateThumbnail(tempInput, tempOutput, position);

      // Upload thumbnail
      const thumbnailKey = `videos/thumbnails/${video.id}/thumb-${i}.jpg`;
      const thumbnailFile = Bun.file(tempOutput);
      await storage.upload(thumbnailFile, thumbnailKey, {
        contentType: "image/jpeg",
      });

      // Create thumbnail record
      await prisma.videoThumbnail.create({
        data: {
          videoId: video.id,
          storageProvider: video.storageProvider,
          storagePath: thumbnailKey,
          timeOffsetSeconds: position,
          width: 640,
          height: Math.round((640 * metadata.height) / metadata.width),
        },
      });

      // Clean up temp file
      await Bun.$`rm ${tempOutput}`.quiet();
    }

    logger.info("Thumbnails generated", {
      videoId: video.id,
      count: thumbnailCount,
    });
  } finally {
    // Clean up temp input
    await Bun.$`rm ${tempInput}`.quiet();
  }
}

async function transcodeVideo(
  job: JobWithVideo,
  quality: string
): Promise<void> {
  const video = job.video;

  // Download video to temp location
  const tempInput = join(
    config.storage.localPath,
    "temp",
    `${job.id}-input.mp4`
  );
  const tempOutput = join(
    config.storage.localPath,
    "temp",
    `${job.id}-output-${quality}.mp4`
  );

  const videoBlob = await storage.download(video.storagePath);
  await Bun.write(tempInput, videoBlob);

  try {
    // Get quality settings
    const settings = getQualitySettings(quality);

    // Transcode
    await ffmpegService.transcode(tempInput, tempOutput, settings);

    // Upload processed video
    const variantKey = `videos/processed/${video.id}/${quality}.mp4`;
    const variantFile = Bun.file(tempOutput);
    await storage.upload(variantFile, variantKey, {
      contentType: "video/mp4",
    });

    // Get file size
    const fileSize = variantFile.size;

    // Create variant record
    await prisma.videoVariant.create({
      data: {
        videoId: video.id,
        quality,
        storageProvider: video.storageProvider,
        storagePath: variantKey,
        fileSize: BigInt(fileSize),
        codec: "h264",
        bitrate: parseInt(settings.bitrate),
        width: settings.width,
        height: settings.height,
      },
    });

    logger.info("Video transcoded", { videoId: video.id, quality });
  } finally {
    // Clean up temp files
    await Bun.$`rm -f ${tempInput} ${tempOutput}`.quiet();
  }
}

function getQualitySettings(quality: string): {
  width: number;
  height: number;
  bitrate: string;
  quality: string;
} {
  switch (quality) {
    case "1080p":
      return { width: 1920, height: 1080, bitrate: "5000k", quality };
    case "720p":
      return { width: 1280, height: 720, bitrate: "2500k", quality };
    case "480p":
      return { width: 854, height: 480, bitrate: "1000k", quality };
    case "360p":
      return { width: 640, height: 360, bitrate: "500k", quality };
    default:
      throw new Error(`Unknown quality: ${quality}`);
  }
}
