import { prisma } from "../../lib/prisma";
import { validateVideoFile, sanitizeFilename } from "../utils/validation";
import { getStorageProvider } from "./storage/storage.factory";
import { queueService } from "./processing/queue.service";
import { logger } from "../utils/logger";
import type { Video, JobType } from "../../generated/prisma/client";

const storage = getStorageProvider();

export interface UploadVideoInput {
  videoFile: File;
  title: string;
  description?: string;
  visibility?: "PUBLIC" | "UNLISTED" | "PRIVATE";
  tags?: string[];
}

export async function uploadVideo(
  input: UploadVideoInput,
  uploaderId: string
): Promise<Video> {
  const { videoFile, title, description, visibility = "PRIVATE", tags } = input;

  // Validate the video file
  await validateVideoFile(videoFile);

  // Generate unique ID for video
  const videoId = crypto.randomUUID();

  // Sanitize filename
  const sanitized = sanitizeFilename(videoFile.name);

  // Create storage path
  const storageKey = `videos/originals/${videoId}/${sanitized}`;

  logger.info("Uploading video", {
    videoId,
    title,
    size: videoFile.size,
    uploaderId,
  });

  // Create video record in database
  const video = await prisma.video.create({
    data: {
      id: videoId,
      title,
      description,
      uploaderId,
      storageProvider: process.env.STORAGE_PROVIDER === "LOCAL" ? "LOCAL" : "S3",
      storagePath: storageKey,
      originalFilename: videoFile.name,
      fileSize: BigInt(videoFile.size),
      mimeType: videoFile.type,
      processingStatus: "PENDING",
      visibility,
    },
  });

  try {
    // Upload to storage
    await storage.upload(videoFile, storageKey, {
      contentType: videoFile.type,
    });

    logger.info("Video uploaded to storage", { videoId, storageKey });

    // Create tags if provided
    if (tags && tags.length > 0) {
      await createOrConnectTags(videoId, tags);
    }

    // Enqueue processing jobs
    const jobTypes: JobType[] = ["THUMBNAIL_GENERATION"];

    // Add transcode jobs based on config
    const qualities = process.env.TRANSCODE_QUALITIES?.split(",") || [
      "720p",
      "480p",
      "360p",
    ];

    for (const quality of qualities) {
      switch (quality) {
        case "1080p":
          jobTypes.push("TRANSCODE_1080P");
          break;
        case "720p":
          jobTypes.push("TRANSCODE_720P");
          break;
        case "480p":
          jobTypes.push("TRANSCODE_480P");
          break;
        case "360p":
          jobTypes.push("TRANSCODE_360P");
          break;
      }
    }

    await queueService.enqueueJobs(videoId, jobTypes);

    logger.info("Processing jobs enqueued", { videoId, jobTypes });

    return video;
  } catch (error) {
    // If upload fails, delete the database record
    await prisma.video.delete({ where: { id: videoId } });
    throw error;
  }
}

async function createOrConnectTags(
  videoId: string,
  tagNames: string[]
): Promise<void> {
  for (const tagName of tagNames) {
    const slug = tagName.toLowerCase().replace(/\s+/g, "-");

    // Upsert tag
    const tag = await prisma.tag.upsert({
      where: { slug },
      update: {},
      create: {
        name: tagName,
        slug,
      },
    });

    // Connect to video
    await prisma.video.update({
      where: { id: videoId },
      data: {
        tags: {
          connect: { id: tag.id },
        },
      },
    });
  }
}
