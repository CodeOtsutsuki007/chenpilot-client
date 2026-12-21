import { beforeEach, describe, expect, it } from "vitest";
import {
  PAYMENT_DRAFTS_STORAGE_KEY,
  clearPaymentDraft,
  getPaymentDraft,
  readPaymentDrafts,
  setPaymentDraft,
  type PaymentDraftMap,
} from "../format";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => data.clear(),
  };
}

defineTestCases();

function defineTestCases() {
  describe("payment drafts", () => {
    beforeEach(() => {
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        value: memoryStorage(),
      });
    });

    it("stores, reads, and clears a payment draft under chenpilot_payment_drafts_v1", () => {
      setPaymentDraft("default", { recipient: "GBRPY...", amount: "10.5", tokenType: "XLM", memo: "test" }, 1_000);
      expect(localStorage.getItem(PAYMENT_DRAFTS_STORAGE_KEY)).toContain("GBRPY...");
      const draft = getPaymentDraft("default");
      expect(draft?.amount).toBe("10.5");
      expect(draft?.tokenType).toBe("XLM");
      expect(readPaymentDrafts()["default"].updatedAt).toBe(1_000);

      clearPaymentDraft("default");
      expect(getPaymentDraft("default")).toBeNull();
    });

    it("returns empty object when payment storage is corrupted", () => {
      localStorage.setItem(PAYMENT_DRAFTS_STORAGE_KEY, "{not-json");
      expect(readPaymentDrafts()).toEqual({});
    });
  });
}
