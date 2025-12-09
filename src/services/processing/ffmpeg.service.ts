import { config } from "../../config/env";
import { logger } from "../../utils/logger";

export interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
  codec: string;
  bitrate: number;
}

export interface TranscodeOptions {
  width: number;
  height: number;
  bitrate: string;
  quality: string;
}

export class FFmpegError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FFmpegError";
  }
}

export class FFmpegService {
  private ffmpegPath: string;
  private ffprobePath: string;

  constructor() {
    this.ffmpegPath = config.video.ffmpegPath;
    this.ffprobePath = config.video.ffprobePath;
  }

  async extractMetadata(inputPath: string): Promise<VideoMetadata> {
    try {
      const proc = Bun.spawn([
        this.ffprobePath,
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_streams",
        "-show_format",
        inputPath,
      ]);

      const output = await new Response(proc.stdout).text();
      await proc.exited;

      if (proc.exitCode !== 0) {
        throw new FFmpegError("Failed to extract video metadata");
      }

      const data = JSON.parse(output);

      // Find video stream
      const videoStream = data.streams.find(
        (s: any) => s.codec_type === "video"
      );

      if (!videoStream) {
        throw new FFmpegError("No video stream found");
      }

      return {
        duration: parseFloat(data.format.duration || "0"),
        width: videoStream.width,
        height: videoStream.height,
        codec: videoStream.codec_name,
        bitrate: parseInt(data.format.bit_rate || "0"),
      };
    } catch (error) {
      logger.error("Failed to extract metadata", { error, inputPath });
      throw error instanceof FFmpegError
        ? error
        : new FFmpegError("Failed to extract metadata");
    }
  }

  async generateThumbnail(
    inputPath: string,
    outputPath: string,
    timeOffset: number
  ): Promise<void> {
    try {
      const proc = Bun.spawn([
        this.ffmpegPath,
        "-ss",
        String(timeOffset),
        "-i",
        inputPath,
        "-vframes",
        "1",
        "-vf",
        "scale=640:-1",
        "-y",
        outputPath,
      ]);

      await proc.exited;

      if (proc.exitCode !== 0) {
        throw new FFmpegError("Failed to generate thumbnail");
      }

      logger.info("Generated thumbnail", { inputPath, outputPath, timeOffset });
    } catch (error) {
      logger.error("Failed to generate thumbnail", {
        error,
        inputPath,
        outputPath,
      });
      throw error instanceof FFmpegError
        ? error
        : new FFmpegError("Failed to generate thumbnail");
    }
  }

  async transcode(
    inputPath: string,
    outputPath: string,
    options: TranscodeOptions
  ): Promise<void> {
    try {
      const args = [
        this.ffmpegPath,
        "-i",
        inputPath,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "23",
        "-vf",
        `scale=${options.width}:${options.height}`,
        "-b:v",
        options.bitrate,
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart", // Enable progressive playback
        "-y",
        outputPath,
      ];

      logger.info("Starting transcode", { inputPath, outputPath, options });

      const proc = Bun.spawn(args);

      await proc.exited;

      if (proc.exitCode !== 0) {
        throw new FFmpegError("Failed to transcode video");
      }

      logger.info("Transcode completed", { inputPath, outputPath, options });
    } catch (error) {
      logger.error("Failed to transcode video", {
        error,
        inputPath,
        outputPath,
        options,
      });
      throw error instanceof FFmpegError
        ? error
        : new FFmpegError("Failed to transcode video");
    }
  }

  async checkFFmpegAvailable(): Promise<boolean> {
    try {
      const proc = Bun.spawn([this.ffmpegPath, "-version"]);
      await proc.exited;
      return proc.exitCode === 0;
    } catch (error) {
      return false;
    }
  }
}

// Export singleton instance
export const ffmpegService = new FFmpegService();
