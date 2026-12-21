export interface LinkedWalletAccount {
  id: string;
  address: string;
  label: string;
  network: "mainnet" | "testnet" | "unknown";
  isReadOnly: boolean;
  isDeployed: boolean;
  isFunded: boolean;
  balance?: string;
  lastActivityAt?: string;
}

const ACCOUNTS_KEY = "linked_wallet_accounts";
const ACTIVE_KEY = "active_wallet_account_id";

export function normalizeWalletAddress(address: string): string {
  return address.trim().toUpperCase();
}

export function readLinkedWalletAccounts(): LinkedWalletAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is LinkedWalletAccount =>
      typeof item === "object" && item !== null &&
      typeof item.id === "string" && typeof item.address === "string" &&
      typeof item.label === "string" &&
      typeof item.isReadOnly === "boolean" &&
      typeof item.isDeployed === "boolean" && typeof item.isFunded === "boolean",
    );
  } catch {
    return [];
  }
}

export function saveLinkedWalletAccounts(accounts: LinkedWalletAccount[]): LinkedWalletAccount[] {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    } catch {
      // Local account management remains usable in memory.
    }
  }
  return accounts;
}

export function readActiveWalletAccountId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACTIVE_KEY);
}

export function saveActiveWalletAccountId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // The active selection can still be held in component state.
  }
}

export function upsertLinkedWalletAccount(account: LinkedWalletAccount): LinkedWalletAccount[] {
  const accounts = readLinkedWalletAccounts();
  const normalizedAddress = normalizeWalletAddress(account.address);
  const existingIndex = accounts.findIndex((item) => normalizeWalletAddress(item.address) === normalizedAddress);
  if (existingIndex >= 0) {
    accounts[existingIndex] = { ...accounts[existingIndex], ...account, address: normalizedAddress };
  } else {
    accounts.push({ ...account, address: normalizedAddress });
  }
  return saveLinkedWalletAccounts(accounts);
}

export function describeWalletCapabilities(account: LinkedWalletAccount): string[] {
  const actions: string[] = [];
  if (account.isReadOnly) {
    actions.push("View balances and activity");
    actions.push("Sending unavailable for read-only account");
  } else {
    actions.push("Send and receive supported");
  }
  if (!account.isDeployed) actions.push("Deployment action unavailable until account is deployed");
  if (!account.isFunded) actions.push("Funding action unavailable until account is funded");
  if (account.network === "unknown") actions.push("Network capabilities unknown");
  return actions;
}
