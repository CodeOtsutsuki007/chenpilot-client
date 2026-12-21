import { SUPPORTED_ASSETS, type SendPaymentRequest, type TokenType } from "@/types";

/**
 * Parses and validates Stellar payment URIs or raw addresses.
 * Supported formats:
 * - stellar:<address>?amount=<amount>&memo=<memo>&memo_type=<text|id|hash>
 * - web+stellar:<address>?amount=<amount>...
 * - Raw Stellar public address (G...)
 */
export interface ParsedPaymentUri {
  recipientAddress: string;
  amount?: string;
  tokenType?: string;
  memo?: string;
  memoType?: 'none' | 'text' | 'id' | 'hash';
  network?: string;
}

export type PaymentUriParseResult =
  | { ok: true; draft: SendPaymentRequest }
  | { ok: false; reason: "unsupported_scheme" | "missing_destination" | "invalid_amount" | "unsupported_asset" | "unsupported_memo" | "invalid_memo" };

export function parsePaymentUri(rawInput: string): ParsedPaymentUri | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();

  // Check if it's a raw Stellar address (G followed by 55 uppercase alphanumeric chars)
  const rawAddressRegex = /^G[A-Z2-7]{55}$/;
  if (rawAddressRegex.test(trimmed)) {
    return { recipientAddress: trimmed };
  }

  // Parse URI schemes
  try {
    let urlToParse = trimmed;
    if (trimmed.startsWith('stellar:') || trimmed.startsWith('web+stellar:')) {
      // replace scheme with http:// for WHATWG URL parser compatibility
      urlToParse = trimmed.replace(/^(stellar:|web\+stellar:)/, 'http://');
    }

    const url = new URL(urlToParse);
    // The pathname or hostname holds the address in stellar:<address>
    let address = url.hostname || url.pathname.replace(/^/+/, '');
    // If pathname had leading slashes or network info, extract the G-address
    const match = address.match(/G[A-Z2-7]{55}/);
    if (!match) return null;
    const recipientAddress = match[0];

    const amount = url.searchParams.get('amount') || undefined;
    if (amount) {
      const parsed = Number(amount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return null;
      }
    }

    const assetCode = url.searchParams.get('asset_code') || url.searchParams.get('asset') || url.searchParams.get('token') || undefined;
    const normalizedAssetCode = assetCode ? assetCode.trim().toUpperCase() : undefined;
    if (normalizedAssetCode && !SUPPORTED_ASSETS.includes(normalizedAssetCode as TokenType)) {
      return null;
    }

    const memo = url.searchParams.get('memo') || undefined;
    const memoTypeParam = (url.searchParams.get('memo_type') || url.searchParams.get('memotype') || '').trim().toLowerCase();
    let memoType: 'none' | 'text' | 'id' | 'hash' = 'none';
    if (memoTypeParam) {
      if (memoTypeParam === 'text' || memoTypeParam === 'id' || memoTypeParam === 'hash') {
        memoType = memoTypeParam;
      } else if (["memo_text", "memotext"].includes(memoTypeParam)) {
        memoType = "text";
      } else if (["memo_id", "memoid"].includes(memoTypeParam)) {
        memoType = "id";
      } else if (["memo_hash", "memohash"].includes(memoTypeParam)) {
        memoType = "hash";
      } else {
        return null;
      }
    } else if (memo) {
      memoType = 'text';
    }

    if (memo && memoType === "text" && memo.length > 28) {
      return null;
    }
    if (memo && memoType === "id" && (!/^\d+$/.test(memo))) {
      return null;
    }
    if (memo && memoType === "hash" && (!/^[0-9a-fA-F]{64}$/.test(memo))) {
      return null;
    }

    const network = url.searchParams.get('network') || undefined;

    return {
      recipientAddress,
      amount,
      tokenType: normalizedAssetCode,
      memo,
      memoType,
      network,
    };
  } catch {
    // Fallback search for any G-address inside the string
    const match = trimmed.match(/G[A-Z2-7]{55}/);
    if (match) {
      return { recipientAddress: match[0] };
    }
    return null;
  }
}

export function parseStellarPaymentUri(value: string): PaymentUriParseResult {
  const parsed = parsePaymentUri(value);
  if (!parsed) {
    if (!value || typeof value !== 'string' || !value.trim().includes(':')) {
      return { ok: false, reason: "unsupported_scheme" };
    }
    return { ok: false, reason: "invalid_amount" };
  }

  return {
    ok: true,
    draft: {
      recipientAddress: parsed.recipientAddress,
      amount: parsed.amount || "",
      tokenType: (parsed.tokenType || "XLM") as TokenType,
      memo: parsed.memo || undefined,
      memoType: parsed.memoType || "none",
    },
  };
}
