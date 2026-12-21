export type AssetGroupMode = "none" | "issuer" | "category";

const STORAGE_KEY = "asset_user_groups";

export function readAssetUserGroups(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? parsed as Record<string, string>
      : {};
  } catch {
    return {};
  }
}

export function saveAssetUserGroup(assetKey: string, category: string): Record<string, string> {
  const groups = readAssetUserGroups();
  const normalized = category.trim().slice(0, 32);
  if (normalized) groups[assetKey] = normalized;
  else delete groups[assetKey];
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
    } catch {
      // Keep grouping in memory if browser storage is unavailable.
    }
  }
  return groups;
}
