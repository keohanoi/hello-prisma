import { prisma } from "../../../lib/prisma";
import { logger } from "../../utils/logger";
import type { JobType, ProcessingStatus } from "../../../generated/prisma/client";
import { processJob } from "./job.processor";

class ProcessingQueue {
  private processing = false;
  private concurrency = 2; // Process 2 jobs concurrently

  async enqueueJobs(videoId: string, jobTypes: JobType[]): Promise<void> {
    // Create job records
    await Promise.all(
      jobTypes.map((jobType) =>
        prisma.videoProcessingJob.create({
          data: {
            videoId,
            jobType,
            status: "PENDING",
            progress: 0,
          },
        })
      )
    );

    logger.info("Enqueued jobs", { videoId, jobTypes });

    // Start processing if not already running
    this.startProcessing();
  }

  private async startProcessing(): Promise<void> {
    if (this.processing) {
      return;
    }

    this.processing = true;

    while (true) {
      // Get pending jobs
      const jobs = await prisma.videoProcessingJob.findMany({
        where: { status: "PENDING" },
        take: this.concurrency,
        orderBy: { createdAt: "asc" },
        include: { video: true },
      });

      if (jobs.length === 0) {
        // No more jobs, stop processing
        this.processing = false;
        break;
      }

      // Process jobs in parallel
      await Promise.allSettled(
        jobs.map(async (job) => {
          try {
            // Mark as processing
            await prisma.videoProcessingJob.update({
              where: { id: job.id },
              data: { status: "PROCESSING" },
            });

            // Process the job
            await processJob(job);

            // Mark as completed
            await prisma.videoProcessingJob.update({
              where: { id: job.id },
              data: {
                status: "COMPLETED",
                progress: 100,
                completedAt: new Date(),
              },
            });

            logger.info("Job completed", { jobId: job.id, type: job.jobType });
          } catch (error) {
            // Mark as failed
            await prisma.videoProcessingJob.update({
              where: { id: job.id },
              data: {
                status: "FAILED",
                error:
                  error instanceof Error ? error.message : "Unknown error",
              },
            });

            logger.error("Job failed", {
              jobId: job.id,
              type: job.jobType,
              error,
            });
          }
        })
      );
    }

    // Check if all jobs for videos are complete and update video status
    await this.updateVideoStatuses();
  }

  private async updateVideoStatuses(): Promise<void> {
    // Find videos with all jobs completed
    const videos = await prisma.video.findMany({
      where: {
        processingStatus: { in: ["PENDING", "PROCESSING"] },
      },
      include: {
        processingJobs: true,
      },
    });

    for (const video of videos) {
      const jobs = video.processingJobs;

      if (jobs.length === 0) {
        continue;
      }

      const allCompleted = jobs.every((j) => j.status === "COMPLETED");
      const anyFailed = jobs.some((j) => j.status === "FAILED");

      if (allCompleted) {
        await prisma.video.update({
          where: { id: video.id },
          data: { processingStatus: "COMPLETED" },
        });
        logger.info("Video processing completed", { videoId: video.id });
      } else if (anyFailed && jobs.every((j) => j.status !== "PENDING" && j.status !== "PROCESSING")) {
        await prisma.video.update({
          where: { id: video.id },
          data: { processingStatus: "FAILED" },
        });
        logger.warn("Video processing failed", { videoId: video.id });
      } else {
        await prisma.video.update({
          where: { id: video.id },
          data: { processingStatus: "PROCESSING" },
        });
      }
    }
  }
}

export const queueService = new ProcessingQueue();
