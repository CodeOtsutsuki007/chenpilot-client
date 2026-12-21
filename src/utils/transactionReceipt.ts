import type { StellarTransaction } from "@/types";
import { getStellarNetworkLabel } from "@/config/stellarNetwork";
import { formatTransactionDate, formatTransactionFee } from "@/utils/format";

/**
 * Only these explicitly named, user-approved transaction fields can enter a
 * shareable receipt. Never serialize the transaction object or arbitrary
 * operation properties: signatures, secret keys and raw signing payloads are
 * intentionally outside this allowlist.
 */
export type TransactionReceiptField =
  | "status"
  | "date"
  | "type"
  | "amount"
  | "fee"
  | "network"
  | "hash"
  | "ledger"
  | "memo"
  | "sender"
  | "recipient";

export const RECEIPT_FIELD_OPTIONS: ReadonlyArray<{
  id: TransactionReceiptField;
  label: string;
  privacySensitive?: boolean;
}> = [
  { id: "status", label: "Status" },
  { id: "date", label: "Date and time" },
  { id: "type", label: "Transaction type" },
  { id: "amount", label: "Amount" },
  { id: "fee", label: "Network fee" },
  { id: "network", label: "Network" },
  { id: "hash", label: "Transaction hash", privacySensitive: true },
  { id: "ledger", label: "Ledger number" },
  { id: "memo", label: "Memo", privacySensitive: true },
  { id: "sender", label: "Sender address", privacySensitive: true },
  { id: "recipient", label: "Recipient address", privacySensitive: true },
];

/** Safe-by-default fields; identifiers, memo and wallet addresses require opt-in. */
export const DEFAULT_RECEIPT_FIELDS: TransactionReceiptField[] = [
  "status",
  "date",
  "type",
  "amount",
  "fee",
  "network",
];

function cleanReceiptValue(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
}

function uniqueValues(values: Array<string | undefined>): string[] {
  return [...new Set(values.map((value) => (value ? cleanReceiptValue(value) : "")).filter(Boolean))];
}

function getOperationAmounts(transaction: StellarTransaction): string[] {
  return transaction.operations
    .filter((operation) => operation.amount !== undefined && operation.amount !== null && String(operation.amount).trim() !== "")
    .map((operation) => {
      const amount = cleanReceiptValue(String(operation.amount));
      const asset = operation.asset || operation.asset_code || (operation.asset_type === "native" ? "XLM" : "");
      return cleanReceiptValue(asset ? `${amount} ${asset}` : amount);
    });
}

/**
 * Build a plain-text receipt locally from a strict field allowlist.
 *
 * No network requests are made. The caller controls every optional field,
 * while arbitrary transaction/operation properties are never copied.
 */
export function buildTransactionReceipt(
  transaction: StellarTransaction,
  selectedFields: readonly TransactionReceiptField[],
): string {
  const selected = new Set(selectedFields);
  const lines = ["ChenPilot transaction receipt", ""];

  const add = (field: TransactionReceiptField, label: string, value: string | number | undefined) => {
    if (!selected.has(field) || value === undefined || value === "") return;
    lines.push(`${label}: ${cleanReceiptValue(String(value))}`);
  };

  if (selected.has("status")) {
    add("status", "Status", transaction.status ?? (transaction.successful ? "Success" : "Failed"));
  }

  if (selected.has("date")) {
    add("date", "Date", formatTransactionDate(transaction.created_at));
  }

  if (selected.has("type")) {
    const types = uniqueValues(transaction.operations.map((operation) =>
      operation.type.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    ));
    add("type", "Transaction type", types.join(", ") || "Stellar transaction");
  }

  if (selected.has("amount")) {
    const amounts = getOperationAmounts(transaction);
    add("amount", amounts.length > 1 ? "Amounts" : "Amount", amounts.join("; "));
  }

  add("fee", "Network fee", selected.has("fee")
    ? formatTransactionFee(transaction.fee_charged, { asset: "XLM" })
    : undefined);
  add("network", "Network", selected.has("network") ? getStellarNetworkLabel() : undefined);
  add("hash", "Transaction hash", transaction.hash);
  add("ledger", "Ledger", transaction.ledger);
  add("memo", "Memo", transaction.memo);

  if (selected.has("sender")) {
    const senders = uniqueValues([
      ...transaction.operations.map((operation) => operation.from),
      transaction.source_account,
    ]);
    add("sender", "Sender", senders.join(", "));
  }

  if (selected.has("recipient")) {
    const recipients = uniqueValues(transaction.operations.map((operation) => operation.to));
    add("recipient", "Recipient", recipients.join(", "));
  }

  const hasSelectedValues = lines.length > 2;
  if (!hasSelectedValues) lines.push("No receipt fields selected.");

  lines.push("", "Generated locally by ChenPilot. Verify transaction details on the Stellar network.");
  return lines.join("\n");
}
