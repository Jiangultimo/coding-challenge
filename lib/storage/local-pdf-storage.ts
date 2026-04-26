import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { describeError, logger as defaultLogger } from "@/lib/logging/logger";
import type { AppLogger, LogContext } from "@/lib/logging/logger";

export interface PdfStorage {
  uploadPdf(path: string, bytes: Uint8Array): Promise<string>;
  downloadPdf(path: string): Promise<Uint8Array>;
  createSignedUrl(path: string, expiresIn: number): Promise<string>;
}

export function createLocalPdfStorage(rootDir: string, logger: AppLogger = defaultLogger): PdfStorage {
  const resolvedRoot = resolve(rootDir);

  return {
    async uploadPdf(path, bytes) {
      const filePath = resolveStoragePath(resolvedRoot, path);
      logger.info("local.storage.upload.started", {
        rootDir: resolvedRoot,
        path,
        byteLength: bytes.byteLength,
      });

      try {
        await mkdir(dirname(filePath), { recursive: true });
        await writeFile(filePath, bytes);
      } catch (error) {
        logger.error("local.storage.upload.failed", {
          rootDir: resolvedRoot,
          path,
          byteLength: bytes.byteLength,
          ...storageErrorContext(error),
        });
        throw error;
      }

      logger.info("local.storage.upload.completed", {
        rootDir: resolvedRoot,
        path,
        byteLength: bytes.byteLength,
      });
      return path;
    },

    async downloadPdf(path) {
      const filePath = resolveStoragePath(resolvedRoot, path);
      logger.info("local.storage.download.started", {
        rootDir: resolvedRoot,
        path,
      });

      try {
        const bytes = new Uint8Array(await readFile(filePath));
        logger.info("local.storage.download.completed", {
          rootDir: resolvedRoot,
          path,
          byteLength: bytes.byteLength,
        });
        return bytes;
      } catch (error) {
        logger.error("local.storage.download.failed", {
          rootDir: resolvedRoot,
          path,
          ...storageErrorContext(error),
        });
        throw error;
      }
    },

    async createSignedUrl(path) {
      resolveStoragePath(resolvedRoot, path);
      const params = new URLSearchParams({ path });
      return `/api/v1/documents/file?${params.toString()}`;
    },
  };
}

export function resolveStoragePath(rootDir: string, path: string): string {
  const resolvedRoot = resolve(rootDir);
  const resolvedPath = resolve(resolvedRoot, path);
  const rootPrefix = resolvedRoot.endsWith(sep) ? resolvedRoot : `${resolvedRoot}${sep}`;

  if (resolvedPath !== resolvedRoot && !resolvedPath.startsWith(rootPrefix)) {
    throw new Error("PDF storage path must stay inside the configured storage directory");
  }

  return resolvedPath;
}

function storageErrorContext(error: unknown): LogContext {
  return { error: describeError(error) };
}
