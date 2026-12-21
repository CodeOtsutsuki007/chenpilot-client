const STORAGE_KEY = "pinned_contacts_by_account";

export function readPinnedContactIds(accountId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return [];
    const ids = (parsed as Record<string, unknown>)[accountId];
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function togglePinnedContact(accountId: string, contactId: string): string[] {
  const pinned = readPinnedContactIds(accountId);
  const next = pinned.includes(contactId)
    ? pinned.filter((id) => id !== contactId)
    : [contactId, ...pinned];
  if (typeof window !== "undefined") {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
      const map = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : {};
      map[accountId] = next;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Pinning should remain usable even if storage is unavailable.
    }
  }
  return next;
}
