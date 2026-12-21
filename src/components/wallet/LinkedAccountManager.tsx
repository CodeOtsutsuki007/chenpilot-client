"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { getStellarNetwork } from "@/config/stellarNetwork";
import {
  describeWalletCapabilities,
  normalizeWalletAddress,
  readActiveWalletAccountId,
  readLinkedWalletAccounts,
  saveActiveWalletAccountId,
  upsertLinkedWalletAccount,
  type LinkedWalletAccount,
} from "@/utils/walletAccounts";

interface LinkedAccountManagerProps {
  currentAddress: string | null;
  currentBalance: string | null;
  currentDeployed: boolean;
  currentFunded: boolean;
  activityCount?: number;
  onActiveAccountChange?: (account: LinkedWalletAccount) => void;
}

export function LinkedAccountManager({
  currentAddress,
  currentBalance,
  currentDeployed,
  currentFunded,
  activityCount = 0,
  onActiveAccountChange,
}: LinkedAccountManagerProps) {
  const [accounts, setAccounts] = useState<LinkedWalletAccount[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState("");
  const [labelDraft, setLabelDraft] = useState("");
  const [error, setError] = useState("");
  const [pendingAccount, setPendingAccount] = useState<LinkedWalletAccount | null>(null);

  useEffect(() => {
    let linked = readLinkedWalletAccounts();
    if (currentAddress) {
      const normalized = normalizeWalletAddress(currentAddress);
      linked = upsertLinkedWalletAccount({
        id: linked.find((item) => normalizeWalletAddress(item.address) === normalized)?.id ?? `wallet-${normalized}`,
        address: normalized,
        label: linked.find((item) => normalizeWalletAddress(item.address) === normalized)?.label ?? "Primary account",
        network: getStellarNetwork(),
        isReadOnly: false,
        isDeployed: currentDeployed,
        isFunded: currentFunded,
        balance: currentBalance ?? undefined,
      });
    }
    setAccounts(linked);
    const storedActive = readActiveWalletAccountId();
    setActiveId(storedActive && linked.some((item) => item.id === storedActive)
      ? storedActive
      : linked[0]?.id ?? null);
  }, [currentAddress, currentBalance, currentDeployed, currentFunded]);

  const active = accounts.find((item) => item.id === activeId) ?? null;

  const addAccount = () => {
    const address = normalizeWalletAddress(addressDraft);
    if (!/^G[A-Z0-9]{55}$/.test(address)) {
      setError("Enter a valid Stellar public key.");
      return;
    }
    const label = labelDraft.trim().slice(0, 32);
    if (!label) {
      setError("Enter a short account label.");
      return;
    }
    const id = `wallet-${address}`;
    const account: LinkedWalletAccount = {
      id,
      address,
      label,
      network: getStellarNetwork(),
      isReadOnly: true,
      isDeployed: false,
      isFunded: false,
    };
    const next = upsertLinkedWalletAccount(account);
    setAccounts(next);
    setAddressDraft("");
    setLabelDraft("");
    setError("");
  };

  const confirmSwitch = () => {
    if (!pendingAccount) return;
    saveActiveWalletAccountId(pendingAccount.id);
    setActiveId(pendingAccount.id);
    onActiveAccountChange?.(pendingAccount);
    setPendingAccount(null);
  };

  return (
    <section aria-labelledby="linked-wallet-accounts-title" className="space-y-4">
      <div>
        <h2 id="linked-wallet-accounts-title" className="text-xl font-semibold">Linked wallet accounts</h2>
        <p className="mt-1 text-sm text-gray-400">Switch account context without signing out.</p>
      </div>

      {accounts.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {accounts.map((account) => (
            <article key={account.id} className={`rounded-lg border p-4 ${account.id === activeId ? "border-cyan-500/50 bg-cyan-500/10" : "border-white/10 bg-slate-950/40"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-white">{account.label}</p>
                  <p className="mt-1 break-all font-mono text-xs text-gray-400">{account.address}</p>
                  {account.id === activeId && <p className="mt-2 text-xs text-cyan-300">Active account</p>}
                </div>
                {account.id !== activeId && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setPendingAccount(account)}>Switch</Button>
                )}
              </div>
              {account.id === activeId && (
                <p className="mt-3 text-xs text-gray-400">Balance: {account.balance ?? "Not loaded"} · Recent activity: {activityCount}</p>
              )}
            </article>
          ))}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <input aria-label="New wallet account label" value={labelDraft} maxLength={32} onChange={(event) => setLabelDraft(event.target.value)} placeholder="Account label" className="rounded border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white" />
        <input aria-label="New wallet public key" value={addressDraft} onChange={(event) => setAddressDraft(event.target.value)} placeholder="G... public key" className="rounded border border-white/10 bg-slate-950 px-3 py-2 font-mono text-sm text-white" />
        <Button type="button" variant="secondary" onClick={addAccount}>Add account</Button>
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      {pendingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="account-switch-title" className="w-full max-w-lg rounded-lg border border-gray-700 bg-gray-950 p-5 text-white shadow-xl">
            <h2 id="account-switch-title" className="text-lg font-semibold">Switch to {pendingAccount.label}?</h2>
            <p className="mt-2 break-all font-mono text-xs text-gray-400">{pendingAccount.address}</p>
            <p className="mt-3 text-sm text-gray-300">Network: {pendingAccount.network}</p>
            <ul className="mt-3 space-y-1 text-xs text-gray-400">
              {describeWalletCapabilities(pendingAccount).map((item) => <li key={item}>{item}</li>)}
            </ul>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setPendingAccount(null)}>Cancel</Button>
              <Button type="button" onClick={confirmSwitch}>Switch account</Button>
            </div>
          </section>
        </div>
      )}

      {active && <p className="text-xs text-gray-500">Active: {active.label} · {active.address.slice(0, 8)}…</p>}
    </section>
  );
}
