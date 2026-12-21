import { describe, expect, it } from "vitest";
import { parseStellarPaymentUri } from "./paymentUri";

describe("parseStellarPaymentUri", () => {
  it("parses a supported payment URI into an editable draft", () => {
    const result = parseStellarPaymentUri(
      "stellar:GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA?amount=12.5&asset_code=USDC&memo=invoice&memo_type=text",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.draft).toEqual({
        recipientAddress: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        amount: "12.5",
        tokenType: "USDC",
        memo: "invoice",
        memoType: "text",
      });
    }
  });

  it("rejects unsupported schemes and assets", () => {
    expect(parseStellarPaymentUri("https://example.com/pay")).toEqual({ ok: false, reason: "unsupported_scheme" });
    expect(parseStellarPaymentUri("stellar:GADDRESS?asset_code=DOGE")).toMatchObject({ ok: false, reason: "unsupported_asset" });
  });

  it("rejects invalid amounts and memos", () => {
    expect(parseStellarPaymentUri("stellar:GADDRESS?amount=-1")).toMatchObject({ ok: false, reason: "invalid_amount" });
    expect(parseStellarPaymentUri("stellar:GADDRESS?memo=letters&memo_type=id")).toMatchObject({ ok: false, reason: "invalid_memo" });
  });
});
