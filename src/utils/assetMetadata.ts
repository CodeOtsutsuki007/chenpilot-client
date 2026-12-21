export interface AssetMetadataSnapshot {
  assetCode: string;
  assetIssuer: string;
  name: string | null;
  iconUrl: string | null;
  refreshedAt: string;
}

const STORAGE_KEY = "asset_metadata_snapshots";

export function readAssetMetadataSnapshots(): Record<string, AssetMetadataSnapshot> {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? parsed as Record<string, AssetMetadataSnapshot>
      : {};
  } catch {
    return {};
  }
}

export function refreshAssetMetadata(assetCode: string, assetIssuer: string): AssetMetadataSnapshot {
  const key = `${assetCode}:${assetIssuer}`;
  const snapshots = readAssetMetadataSnapshots();
  const snapshot: AssetMetadataSnapshot = {
    assetCode,
    assetIssuer,
    name: snapshots[key]?.name ?? null,
    iconUrl: null,
    refreshedAt: new Date().toISOString(),
  };
  snapshots[key] = snapshot;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshots));
    } catch {
      // Metadata freshness remains available in the in-memory snapshot for this view.
    }
  }
  return snapshot;
}

export function getAssetMetadataKey(assetCode: string, assetIssuer: string): string {
  return `${assetCode}:${assetIssuer}`;
}
