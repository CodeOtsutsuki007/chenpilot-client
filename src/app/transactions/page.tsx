"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { RootState, AppDispatch } from "@/store";
import {
  getTransactionHistory,
  refreshTransactionHistory,
  setTransactionFilter,
  clearTransactionFilters,
} from "@/store/slices/accountSlice";
import type { TransactionFilters as TransactionFiltersType } from "@/store/slices/accountSlice";
import { singleFlight } from "@/services/api";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { RefreshCw, ReceiptText } from "lucide-react";
import TransactionFilters from "@/components/dashboard/TransactionFilters";
import TransactionTable from "@/components/dashboard/TransactionTable";
import { formatRelativeTime } from "@/utils/format";

/**
 * Format a timestamp for display, tolerating missing/invalid values so a bad
 * value never renders "Invalid Date" to the user.
 */
function formatLastUpdated(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return formatRelativeTime(parsed);
}

export default function TransactionsPage() {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const { status, transactions } = useSelector(
    (state: RootState) => state.account,
  );

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [filters, setFilters] = useState<TransactionFiltersType>({
    type: 'all',
    asset: 'all',
    direction: 'all',
    status: 'all',
    startDate: '',
    endDate: '',
  });

  const publicKey = status?.publicKey ?? null;
  const hasHistory = transactions.transactions.length > 0;
  const lastUpdatedLabel = useMemo(
    () => formatLastUpdated(transactions.lastUpdatedAt),
    [transactions.lastUpdatedAt],
  );
  const pendingConfirmations = useMemo(
    () => transactions.pending.filter((entry) => entry.status === "pending"),
    [transactions.pending],
  );

  // Initial load only. A background refresh keeps the existing history visible.
  // Aborting the dispatched thunk on unmount cancels the in-flight Horizon
  // request via the thunk's abort signal.
  useEffect(() => {
    if (!publicKey) return;

    const request = dispatch(getTransactionHistory(publicKey));
    return () => {
      request?.abort?.();
    };
  }, [dispatch, publicKey]);

  const handleRetry = useCallback(() => {
    if (!publicKey) return;
    void dispatch(getTransactionHistory(publicKey));
  }, [dispatch, publicKey]);

  /**
   * Reload only the newest history page. The refresh is de-duplicated through
   * a single-flight guard so a double click (or any overlapping trigger) joins
   * the in-flight request instead of issuing a second one.
   */
  const handleRefresh = useCallback(() => {
    if (!publicKey) {
      return;
    }
    void singleFlight
      .run(`transaction-history:${publicKey}`, () =>
        dispatch(refreshTransactionHistory(publicKey)).unwrap(),
      )
      .catch(() => {
        // The failure is surfaced through `transactions.refreshError`; it must
        // not clear the history already on screen.
      });
  }, [dispatch, publicKey]);

  const handleFilterChange = (newFilters: Partial<TransactionFiltersType>) => {
    const updatedFilters = { ...filters, ...newFilters };
    setFilters(updatedFilters);
    dispatch(setTransactionFilter(newFilters));
    setCurrentPage(1); // Reset to first page when filters change
  };

  const handleClearFilters = () => {
    setFilters({
      type: 'all',
      asset: 'all',
      direction: 'all',
      status: 'all',
      startDate: '',
      endDate: '',
    });
    dispatch(clearTransactionFilters());
    setCurrentPage(1);
  };

  const filteredTransactions = transactions.transactions.filter((tx) => {
    if (filters.status !== 'all') {
      const txStatus = tx.status || (tx.successful ? 'success' : 'failed');
      if (txStatus !== filters.status) return false;
    }

    if (filters.type !== 'all' && tx.operations.length > 0) {
      const mainOpType = tx.operations[0].type;
      if (mainOpType !== filters.type) return false;
    }

    if (filters.asset !== 'all' && tx.operations.length > 0) {
      const mainOpAsset = tx.operations[0].asset;
      if (mainOpAsset !== filters.asset) return false;
    }

    if (filters.startDate) {
      const txDate = new Date(tx.created_at);
      const filterDate = new Date(filters.startDate);
      if (txDate < filterDate) return false;
    }

    if (filters.endDate) {
      const txDate = new Date(tx.created_at);
      const filterDate = new Date(filters.endDate);
      filterDate.setHours(23, 59, 59, 999);
      if (txDate > filterDate) return false;
    }

    return true;
  });

  if (transactions.isLoading && !hasHistory) {
    return (
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">Transaction History</h1>
        <div className="text-center" role="status">
          Loading transactions...
        </div>
      </div>
    );
  }

  if (transactions.error && !hasHistory) {
    return (
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-6">Transaction History</h1>
        <Card className="border-red-200 dark:border-red-900">
          <div role="alert" className="space-y-4">
            <p className="text-red-700 dark:text-red-300">Error: {transactions.error}</p>
            {publicKey && (
              <Button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-2"
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Retry
              </Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Transaction History</h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            {transactions.isRefreshing
              ? "Refreshing newest transactions..."
              : lastUpdatedLabel
                ? `Last updated ${lastUpdatedLabel}`
                : "Not yet updated"}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={handleRefresh}
          disabled={!publicKey}
          loading={transactions.isRefreshing}
          aria-label="Refresh transaction history"
          className="inline-flex items-center gap-2"
        >
          {!transactions.isRefreshing && (
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
          )}
          {transactions.isRefreshing ? "Refreshing" : "Refresh"}
        </Button>
      </div>

      <div className="mb-6">
        <TransactionFilters
          filters={filters}
          onFilterChange={handleFilterChange}
          onClearFilters={handleClearFilters}
        />
      </div>

      {transactions.refreshError && (
        <Card className="mb-4 border-red-200 dark:border-red-900">
          <div role="alert" className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-red-700 dark:text-red-300">
              Could not refresh transactions: {transactions.refreshError}
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={handleRefresh}
              disabled={transactions.isRefreshing}
              className="inline-flex items-center gap-2"
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Retry refresh
            </Button>
          </div>
        </Card>
      )}

      {pendingConfirmations.length > 0 && (
        <Card className="mb-4">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            Awaiting confirmation
          </h2>
          <ul className="mt-2 space-y-1">
            {pendingConfirmations.map((entry) => (
              <li
                key={entry.hash}
                role="status"
                className="flex items-center justify-between text-sm text-yellow-700 dark:text-yellow-300"
              >
                <span>{entry.label}</span>
                <span>Pending</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!hasHistory ? (
        <EmptyState
          icon={<ReceiptText aria-hidden="true" className="h-8 w-8" />}
          title="No transactions yet"
          description="Your completed transactions will appear here. Start with a wallet transfer or payment."
          action={{ label: "Go to dashboard", onClick: () => router.push("/dashboard") }}
        />
      ) : filteredTransactions.length === 0 ? (
        <Card>
          <div className="text-center py-12">
            <p className="text-gray-400 mb-2">No transactions match your filters</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
            >
              Clear filters
            </Button>
          </div>
        </Card>
      ) : (
        <TransactionTable
          transactions={filteredTransactions}
          isLoading={transactions.isLoading}
          error={transactions.error}
          currentPage={currentPage}
          pageSize={pageSize}
          totalCount={filteredTransactions.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      )}
    </div>
  );
}
