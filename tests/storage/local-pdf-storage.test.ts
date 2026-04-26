import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalPdfStorage } from "@/lib/storage/local-pdf-storage";
import type { AppLogger } from "@/lib/logging/logger";

let tempDirs: string[] = [];

function createMockLogger(): AppLogger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    now: vi.fn(),
  };
}

async function createTempStorageDir() {
  const dir = await mkdtemp(join(tmpdir(), "pdf-storage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  tempDirs = [];
});

describe("local PDF storage adapter", () => {
  it("uploads and downloads PDFs under the configured storage directory", async () => {
    const rootDir = await createTempStorageDir();
    const logger = createMockLogger();
    const storage = createLocalPdfStorage(rootDir, logger);

    const path = await storage.uploadPdf("doc_1/report.pdf", new Uint8Array([1, 2, 3]));
    const bytes = await storage.downloadPdf("doc_1/report.pdf");

    expect(path).toBe("doc_1/report.pdf");
    expect(bytes).toEqual(new Uint8Array([1, 2, 3]));
    await expect(readFile(join(rootDir, "doc_1", "report.pdf"))).resolves.toEqual(Buffer.from([1, 2, 3]));
    expect(logger.info).toHaveBeenCalledWith(
      "local.storage.upload.completed",
      expect.objectContaining({ path: "doc_1/report.pdf", byteLength: 3 }),
    );
  });

  it("creates local API file URLs for PDF previews", async () => {
    const rootDir = await createTempStorageDir();
    const storage = createLocalPdfStorage(rootDir);

    expect(await storage.createSignedUrl("doc_1/report 2026.pdf", 600)).toBe(
      "/api/v1/documents/file?path=doc_1%2Freport+2026.pdf",
    );
  });

  it("rejects path traversal outside of the storage directory", async () => {
    const rootDir = await createTempStorageDir();
    const storage = createLocalPdfStorage(rootDir);

    await expect(storage.uploadPdf("../outside.pdf", new Uint8Array())).rejects.toThrow(
      "PDF storage path must stay inside the configured storage directory",
    );
  });
});
