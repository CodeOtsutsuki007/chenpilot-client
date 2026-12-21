import { SUPPORTED_ASSETS, type SendPaymentRequest, type TokenType } from "@/types";

export type PaymentUriParseResult =
  | { ok: true; draft: SendPaymentRequest }
  | { ok: false; reason: "unsupported_scheme" | "missing_destination" | "invalid_amount" | "unsupported_asset" | "unsupported_memo" | "invalid_memo" };

export function parseStellarPaymentUri(value: string): PaymentUriParseResult {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return { ok: false, reason: "unsupported_scheme" };
  }

  if (url.protocol !== "stellar:") {
    return { ok: false, reason: "unsupported_scheme" };
  }

  const destination = decodeURIComponent(url.pathname).replace(/^pay:/i, "").trim();
  if (!destination) return { ok: false, reason: "missing_destination" };

  const amount = url.searchParams.get("amount")?.trim();
  if (amount) {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { ok: false, reason: "invalid_amount" };
    }
  }

  const assetCode = url.searchParams.get("asset_code")?.trim().toUpperCase();
  if (assetCode && !SUPPORTED_ASSETS.includes(assetCode as TokenType)) {
    return { ok: false, reason: "unsupported_asset" };
  }

  const memoTypeParam = url.searchParams.get("memo_type")?.trim().toLowerCase();
  let memoType: SendPaymentRequest["memoType"] = "none";
  if (memoTypeParam) {
    if (memoTypeParam === "text" || memoTypeParam === "id" || memoTypeParam === "hash") {
      memoType = memoTypeParam;
    } else if (["memo_text", "memotext"].includes(memoTypeParam)) {
      memoType = "text";
    } else if (["memo_id", "memoid"].includes(memoTypeParam)) {
      memoType = "id";
    } else if (["memo_hash", "memohash"].includes(memoTypeParam)) {
      memoType = "hash";
    } else {
      return { ok: false, reason: "unsupported_memo" };
    }
  }

  const memo = url.searchParams.get("memo")?.trim();
  if (memo && memoType === "none") memoType = "text";
  if (memo && memoType === "text" && memo.length > 28) {
    return { ok: false, reason: "invalid_memo" };
  }
  if (memo && memoType === "id" && (!/^\d+$/.test(memo))) {
    return { ok: false, reason: "invalid_memo" };
  }
  if (memo && memoType === "hash" && (!/^[0-9a-fA-F]{64}$/.test(memo))) {
    return { ok: false, reason: "invalid_memo" };
  }

  return {
    ok: true,
    draft: {
      recipientAddress: destination,
      amount: amount || "",
      tokenType: (assetCode || "XLM") as TokenType,
      memo: memo || undefined,
      memoType,
    },
  };
}
