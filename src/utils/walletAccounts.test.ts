import { beforeEach, describe, expect, it } from "vitest";
import {
  describeWalletCapabilities,
  normalizeWalletAddress,
  readLinkedWalletAccounts,
  saveActiveWalletAccountId,
  upsertLinkedWalletAccount,
} from "./walletAccounts";

describe("walletAccounts", () => {
  beforeEach(() => localStorage.clear());

  it("normalizes and de-duplicates linked account addresses", () => {
    const address = `G${"A".repeat(55)}`;
    upsertLinkedWalletAccount({
      id: "wallet-1",
      address: address.toLowerCase(),
      label: "Primary",
      network: "testnet",
      isReadOnly: false,
      isDeployed: true,
      isFunded: true,
    });
    upsertLinkedWalletAccount({
      id: "wallet-1",
      address,
      label: "Updated primary",
      network: "testnet",
      isReadOnly: false,
      isDeployed: true,
      isFunded: true,
    });

    expect(readLinkedWalletAccounts()).toHaveLength(1);
    expect(readLinkedWalletAccounts()[0].label).toBe("Updated primary");
  });

  it("explains capabilities before an account switch", () => {
    expect(describeWalletCapabilities({
      id: "read-only",
      address: "GTEST",
      label: "Read-only",
      network: "unknown",
      isReadOnly: true,
      isDeployed: false,
      isFunded: false,
    })).toEqual(expect.arrayContaining([
      "View balances and activity",
      "Sending unavailable for read-only account",
      "Network capabilities unknown",
    ]));
  });

  it("saves an active account id and normalizes addresses", () => {
    saveActiveWalletAccountId("wallet-1");
    expect(localStorage.getItem("active_wallet_account_id")).toBe("wallet-1");
    expect(normalizeWalletAddress(" gaddress ")).toBe("GADDRESS");
  });
});
