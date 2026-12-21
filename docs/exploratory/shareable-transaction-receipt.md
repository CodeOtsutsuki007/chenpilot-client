# Privacy-conscious shareable transaction receipts

## User need and technical feasibility

Users may need a concise record of a completed Stellar payment to share with a recipient or keep outside the wallet. The transaction history already contains the confirmed transaction status, timestamp, operation amounts, network fee, ledger, and public transaction hash. These fields can be assembled into a plain-text receipt on the device; no receipt-specific backend endpoint or signing flow is required.

## Privacy model

- Receipt text is generated in the browser from a strict allowlist of known transaction fields.
- The default receipt includes status, date/time, transaction type, amount, network fee, and network.
- Transaction hash, memo, sender address, and recipient address are optional and unchecked by default.
- The user can preview the receipt and change the selected fields before copying or sharing.
- Sharing uses the browser's native Web Share API when available. Otherwise, the receipt is copied to the clipboard.
- The feature does not make a network request, persist a receipt, serialize the transaction object, or include secret keys, signatures, raw XDR, signing payloads, or arbitrary operation properties.

## Existing work and scope

A repository search found no existing shareable transaction-receipt feature. The existing transaction detail drawer already presents the confirmed transaction data and is therefore the natural place for the receipt controls.

The feature is client-side and does not change payment submission, transaction signing, server contracts, or transaction history records.

## Verification

- Unit tests cover default-field selection, opt-in fields, omission of unexpected signing-related properties, control-character sanitization, and an empty selection.
- Component tests cover receipt preview and opt-in to memo and transaction hash.
