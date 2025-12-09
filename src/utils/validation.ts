import { config } from "../config/env";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function sanitizeFilename(filename: string): string {
  return (
    filename
      .replace(/[^a-zA-Z0-9._-]/g, "_") // Remove special chars
      .replace(/\.{2,}/g, ".") // Prevent path traversal
      .slice(0, 255)
  ); // Limit length
}

export function validateStorageKey(key: string): void {
  if (key.includes("..") || key.includes("~")) {
    throw new ValidationError("Invalid storage key: path traversal detected");
  }
  if (key.startsWith("/")) {
    throw new ValidationError("Storage key must be relative");
  }
}

export async function validateVideoFile(file: File): Promise<void> {
  // Check file size
  const maxSizeBytes = config.video.maxUploadSizeMB * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    throw new ValidationError(
      `File too large (max ${config.video.maxUploadSizeMB}MB)`
    );
  }

  if (file.size === 0) {
    throw new ValidationError("File is empty");
  }

  // Check MIME type
  if (!config.video.allowedFormats.includes(file.type)) {
    throw new ValidationError(
      `Invalid MIME type: ${file.type}. Allowed: ${config.video.allowedFormats.join(", ")}`
    );
  }

  // Check extension
  const ext = file.name.split(".").pop()?.toLowerCase();
  const allowedExts = ["mp4", "mov", "avi", "webm", "mkv"];
  if (!ext || !allowedExts.includes(ext)) {
    throw new ValidationError(
      `Invalid file extension: ${ext}. Allowed: ${allowedExts.join(", ")}`
    );
  }

  // Validate magic numbers (first bytes of file)
  await validateMagicNumbers(file);
}

async function validateMagicNumbers(file: File): Promise<void> {
  const blob = file.slice(0, 12);
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Define known video file signatures
  const signatures: Record<string, number[][]> = {
    mp4: [[0x00, 0x00, 0x00]], // ftyp box
    mov: [[0x00, 0x00, 0x00]], // ftyp box (same as MP4)
    avi: [[0x52, 0x49, 0x46, 0x46]], // RIFF
    webm: [[0x1a, 0x45, 0xdf, 0xa3]], // EBML
    mkv: [[0x1a, 0x45, 0xdf, 0xa3]], // EBML
  };

  // Check if file matches any known signature
  let isValid = false;

  for (const sigs of Object.values(signatures)) {
    for (const sig of sigs) {
      let matches = true;
      for (let i = 0; i < sig.length; i++) {
        if (bytes[i] !== sig[i]) {
          matches = false;
          break;
        }
      }
      if (matches) {
        isValid = true;
        break;
      }
    }
    if (isValid) break;
  }

  if (!isValid) {
    throw new ValidationError(
      "File does not appear to be a valid video file (magic number check failed)"
    );
  }
}

export function parseRangeHeader(
  rangeHeader: string | null | undefined,
  fileSize: bigint
): { start: number; end: number; total: number } {
  const total = Number(fileSize);

  if (!rangeHeader) {
    return { start: 0, end: total - 1, total };
  }

  // Parse "bytes=start-end"
  const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
  if (!match) {
    return { start: 0, end: total - 1, total };
  }

  const start = parseInt(match[1]!, 10);
  const end = match[2] ? parseInt(match[2], 10) : total - 1;

  // Validate range
  if (start >= total || end >= total || start > end) {
    throw new ValidationError("Invalid range");
  }

  return { start, end, total };
}
