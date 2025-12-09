import { prisma } from "../../lib/prisma";
import { getStorageProvider } from "./storage/storage.factory";
import type { Video, Prisma } from "../../generated/prisma/client";

const storage = getStorageProvider();

export interface SearchParams {
  q?: string;
  tags?: string;
  uploaderId?: string;
  visibility?: "PUBLIC" | "UNLISTED" | "PRIVATE";
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function getVideoById(
  id: string,
  includeRelations: boolean = true
) {
  return await prisma.video.findUnique({
    where: { id },
    include: includeRelations
      ? {
          uploader: {
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
            },
          },
          tags: true,
          thumbnails: { orderBy: { timeOffsetSeconds: "asc" } },
          variants: { orderBy: { quality: "desc" } },
        }
      : undefined,
  });
}

export async function searchVideos(
  params: SearchParams
): Promise<PaginatedResult<Video>> {
  const { q, tags, uploaderId, visibility, page = 1, limit = 20 } = params;

  const where: Prisma.VideoWhereInput = {
    AND: [
      // Text search (title, description)
      q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
            ],
          }
        : {},

      // Tag filtering
      tags
        ? {
            tags: {
              some: { slug: { in: tags.split(",") } },
            },
          }
        : {},

      // Uploader filter
      uploaderId ? { uploaderId } : {},

      // Visibility filter
      visibility ? { visibility } : {},

      // Only show completed videos in search results
      { processingStatus: "COMPLETED" },
    ],
  };

  const [data, total] = await Promise.all([
    prisma.video.findMany({
      where,
      include: {
        tags: true,
        uploader: { select: { id: true, name: true } },
        thumbnails: { take: 1 },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.video.count({ where }),
  ]);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function updateVideo(
  id: string,
  data: {
    title?: string;
    description?: string;
    visibility?: "PUBLIC" | "UNLISTED" | "PRIVATE";
  }
) {
  return await prisma.video.update({
    where: { id },
    data,
  });
}

export async function deleteVideo(id: string): Promise<void> {
  const video = await prisma.video.findUnique({
    where: { id },
    include: {
      variants: true,
      thumbnails: true,
    },
  });

  if (!video) {
    throw new Error("Video not found");
  }

  // Delete from storage
  const keysToDelete = [
    video.storagePath,
    ...video.variants.map((v) => v.storagePath),
    ...video.thumbnails.map((t) => t.storagePath),
  ];

  await storage.deleteMany(keysToDelete);

  // Delete from database (cascade will handle related records)
  await prisma.video.delete({
    where: { id },
  });
}
