export type AssetScanResult = {
  assetCount: number;
  assetBytes: number;
  unusedAssetCount: number;
  unusedAssetBytes: number;
  duplicateAssetCount: number;
  duplicateAssetBytes: number;
  cleanableAssetIds: string[];
  cleanableAssetBytes: number;
  assetScanComplete: boolean;
};

export type StorageScan = {
  idbProjectCount: number;
  projectCount: number;
  projectBytes: number;
  staleMetaCount: number;
  staleMetaBytes: number;
  orphanChunkCount: number;
  orphanChunkBytes: number;
} & AssetScanResult;
