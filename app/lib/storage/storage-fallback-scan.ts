import { readAssetFallback } from "./asset-fallback";
import { readProjectFallback } from "./project-fallback";
import { analyzeAssetList } from "./storage-asset-scan";
import { measureAndCollectMedia } from "./storage-metrics";
import type { StorageScan } from "./storage-scan-types";

export async function scanFallbackStorage(): Promise<StorageScan> {
  const projects = readProjectFallback();
  const references = new Set<string>();
  let projectBytes = 0;
  for (const project of projects) {
    projectBytes += await measureAndCollectMedia(project, references);
  }
  const assetScan = await analyzeAssetList(readAssetFallback(), references);
  return {
    idbProjectCount: 0,
    projectCount: projects.length,
    projectBytes,
    ...assetScan,
    staleMetaCount: 0,
    staleMetaBytes: 0,
    orphanChunkCount: 0,
    orphanChunkBytes: 0,
  };
}
