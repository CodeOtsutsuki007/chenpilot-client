# Transaction history calendar-date grouping

## User need

Date headings make a long transaction history easier to scan by visually separating transactions from different calendar days. The existing table already shows each transaction's exact timestamp; grouping adds day context without removing that detail.

## Feasibility and implementation

- The transaction history is sourced from Stellar Horizon in descending order and each record already contains an ISO timestamp in `created_at`.
- The shared transaction table can insert a full-width date heading at each calendar-day boundary without changing row content or ordering.
- Headings use the account's existing date-format locale preference (introduced by merged PR #583).
- Group keys and headings use the same timezone as the timestamp column. Until explicit timezone selection is implemented, this follows the existing UTC-by-default transaction formatting policy. The table accepts a timezone override for future preference integration.
- Missing or invalid timestamps remain visible under a `Date unavailable` heading rather than producing an invalid date label.

## Overlap

- **PR #583 (merged):** already provides regional date/time/number locale preferences. This change consumes the existing date locale; it does not add another locale setting.
- **Issue #714 (open):** separately proposes letting users choose a timezone for transaction and activity times. This change does not introduce timezone settings or duplicate that preference work; it keeps grouping aligned with the current UTC policy and supports a supplied timezone when the preference becomes available.

## Scope

This change is limited to grouping existing transaction rows by calendar date. It preserves the timestamp, transaction ordering, pagination controls, filters, and transaction detail behavior.
