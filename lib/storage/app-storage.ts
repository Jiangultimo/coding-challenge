import { getServerEnv } from "@/lib/config/env";
import { createLocalPdfStorage } from "@/lib/storage/local-pdf-storage";

export function createAppPdfStorage() {
  return createLocalPdfStorage(getServerEnv().PDF_STORAGE_DIR);
}
