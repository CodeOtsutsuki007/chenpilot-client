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
    const memo = url.searchParams.get('memo') || undefined;
    const memoTypeParam = url.searchParams.get('memo_type') || url.searchParams.get('memotype');
    let memoType: 'none' | 'text' | 'id' | 'hash' = 'none';
    if (memoTypeParam === 'text' || memoTypeParam === 'id' || memoTypeParam === 'hash') {
      memoType = memoTypeParam;
    } else if (memo) {
      memoType = 'text';
    }

    const tokenType = url.searchParams.get('asset') || url.searchParams.get('token') || undefined;
    const network = url.searchParams.get('network') || undefined;

    return {
      recipientAddress,
      amount,
      tokenType: tokenType ? tokenType.toUpperCase() : undefined,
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
