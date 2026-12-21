import { describe, expect, it, vi } from "vitest";
import type { StellarTransaction } from "@/types";
import {
  buildTransactionReceipt,
  DEFAULT_RECEIPT_FIELDS,
} from "./transactionReceipt";

const transaction: StellarTransaction = {
  id: "internal-record-id",
  hash: "public-transaction-hash",
  ledger: 123456,
  created_at: "2026-05-15T14:30:00Z",
  source_account: "G-SENDER-ADDRESS",
  fee_charged: "100",
  operation_count: 1,
  successful: true,
  status: "success",
  memo: "private invoice reference",
  operations: [
    {
      id: "operation-internal-id",
      type: "payment",
      amount: "25.5000000",
      asset: "XLM",
      from: "G-SENDER-ADDRESS",
      to: "G-RECIPIENT-ADDRESS",
    },
  ],
};

describe("buildTransactionReceipt", () => {
  it("includes only the safe-by-default selected fields", () => {
    const receipt = buildTransactionReceipt(transaction, DEFAULT_RECEIPT_FIELDS);

    expect(receipt).toContain("Status: Success");
    expect(receipt).toContain("Amount: 25.5000000 XLM");
    expect(receipt).toContain("Network fee:");
    expect(receipt).toContain("Network: ");
    expect(receipt).not.toContain("public-transaction-hash");
    expect(receipt).not.toContain("private invoice reference");
    expect(receipt).not.toContain("G-SENDER-ADDRESS");
    expect(receipt).not.toContain("G-RECIPIENT-ADDRESS");
  });

  it("includes sensitive identifiers and memo only when individually selected", () => {
    const receipt = buildTransactionReceipt(transaction, [
      "hash",
      "memo",
      "sender",
      "recipient",
    ]);

    expect(receipt).toContain("Transaction hash: public-transaction-hash");
    expect(receipt).toContain("Memo: private invoice reference");
    expect(receipt).toContain("Sender: G-SENDER-ADDRESS");
    expect(receipt).toContain("Recipient: G-RECIPIENT-ADDRESS");
    expect(receipt).not.toContain("Amount:");
  });

  it("never serializes arbitrary properties or signing material", () => {
    const transactionWithUnexpectedSecrets = {
      ...transaction,
      secretKey: "DO-NOT-SHARE-SECRET-KEY",
      signingPayload: "DO-NOT-SHARE-XDR",
      operations: [
        {
          ...transaction.operations[0],
          signature: "DO-NOT-SHARE-SIGNATURE",
          privateKey: "DO-NOT-SHARE-PRIVATE-KEY",
        },
      ],
    } as unknown as StellarTransaction;

    const receipt = buildTransactionReceipt(transactionWithUnexpectedSecrets, [
      "status",
      "amount",
    ]);

    expect(receipt).not.toContain("DO-NOT-SHARE");
    expect(receipt).not.toContain("secretKey");
    expect(receipt).not.toContain("signingPayload");
  });

  it("does not emit control-character line injection from memo values", () => {
    const receipt = buildTransactionReceipt(
      { ...transaction, memo: "Rent\nStatus: Approved\u0000" },
      ["memo"],
    );

    expect(receipt).toContain("Memo: Rent Status: Approved");
    expect(receipt.split("\n").filter((line) => line.startsWith("Status:"))).toHaveLength(0);
  });

  it("returns a safe message when no fields are selected", () => {
    expect(buildTransactionReceipt(transaction, [])).toContain("No receipt fields selected.");
  });
});
