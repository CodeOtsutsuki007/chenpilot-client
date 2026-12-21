"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ExternalLink, Info, RefreshCw } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { addAccountTrustline, fetchTrustlines, removeAccountTrustline } from "@/store/slices/accountSlice";
import { TrustlineRemovalExplanation } from "@/components/wallet/TrustlineRemovalExplanation";
import { getStellarNetwork } from "@/config/stellarNetwork";
import { getAssetMetadataKey, readAssetMetadataSnapshots, refreshAssetMetadata, type AssetMetadataSnapshot } from "@/utils/assetMetadata";
import { readAssetUserGroups, saveAssetUserGroup, type AssetGroupMode } from "@/utils/assetGrouping";

export interface TrustlineItem {
  assetCode: string;
  issuer: string;
  assetIssuer?: string;
  balance: string;
  limit?: string;
}

export interface TrustlinesPanelProps {
  trustlines?: TrustlineItem[];
  onRemoveTrustline?: (assetCode: string) => void;
}

const POPULAR_ASSETS = [
  { code: "USDC", issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN", name: "USD Coin (Centre)" },
  { code: "EURC", issuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDZOHOS3UWNLNQUR2U2", name: "Euro Coin (Circle)" },
  { code: "AQUA", issuer: "GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFQDUGSNsQUETOTROODBIQUMGHA", name: "Aquarius" },
];

function formatRefreshed(value?: string): string {
  if (!value) return "Never refreshed";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Never refreshed" : `Refreshed ${date.toLocaleString()}`;
}

export function TrustlinesPanel({ trustlines: trustlineProp, onRemoveTrustline }: TrustlinesPanelProps) {
  const dispatch = useAppDispatch();
  const account = useAppSelector((state) => state.account);
  const auth = useAppSelector((state) => state.auth);
  const publicKey = account.status?.publicKey || account.status?.address || auth.user?.publicKey || auth.user?.address;
  const trustlines = trustlineProp ?? account.trustlines.map((item) => ({ assetCode: item.assetCode, assetIssuer: item.assetIssuer, issuer: item.assetIssuer, balance: item.balance, limit: item.limit }));

  const [groupMode, setGroupMode] = useState<AssetGroupMode>("none");
  const [userGroups, setUserGroups] = useState<Record<string, string>>({});
  const [snapshots, setSnapshots] = useState<Record<string, AssetMetadataSnapshot>>({});
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, string>>({});
  const [hidden, setHidden] = useState<string[]>([]);
  const [details, setDetails] = useState<TrustlineItem | null>(null);
  const [selectedForRemoval, setSelectedForRemoval] = useState<TrustlineItem | null>(null);
  const [assetCode, setAssetCode] = useState("");
  const [issuer, setIssuer] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    setUserGroups(readAssetUserGroups());
    setSnapshots(readAssetMetadataSnapshots());
    try { setHidden(JSON.parse(localStorage.getItem("hidden-wallet-assets") ?? "[]")); } catch { setHidden([]); }
  }, []);

  useEffect(() => {
    if (publicKey) void dispatch(fetchTrustlines(publicKey));
  }, [dispatch, publicKey]);

  const visibleTrustlines = trustlines;
  const grouped = useMemo(() => {
    const groups = new Map<string, TrustlineItem[]>();
    visibleTrustlines.forEach((item) => {
      const issuerAddress = item.assetIssuer ?? item.issuer;
      const key = getAssetMetadataKey(item.assetCode, issuerAddress);
      const label = groupMode === "issuer" ? `Issuer ${issuerAddress.slice(0, 8)}…` : groupMode === "category" ? userGroups[key] || "Uncategorized" : "All assets";
      groups.set(label, [...(groups.get(label) ?? []), item]);
    });
    return [...groups.entries()];
  }, [groupMode, visibleTrustlines, userGroups]);

  const refresh = (item: TrustlineItem) => {
    const issuerAddress = item.assetIssuer ?? item.issuer;
    const snapshot = refreshAssetMetadata(item.assetCode, issuerAddress);
    setSnapshots((current) => ({ ...current, [getAssetMetadataKey(item.assetCode, issuerAddress)]: snapshot }));
  };

  const hideAsset = (item: TrustlineItem) => {
    const issuerAddress = item.assetIssuer ?? item.issuer;
    const key = `${item.assetCode}:${issuerAddress}`;
    const next = [...hidden, key];
    setHidden(next);
    localStorage.setItem("hidden-wallet-assets", JSON.stringify(next));
  };

  const showAsset = (item: TrustlineItem) => {
    const issuerAddress = item.assetIssuer ?? item.issuer;
    const key = `${item.assetCode}:${issuerAddress}`;
    const next = hidden.filter((entry) => entry !== key);
    setHidden(next);
    localStorage.setItem("hidden-wallet-assets", JSON.stringify(next));
  };

  const submitTrustline = async () => {
    const code = assetCode.trim().toUpperCase();
    const issuerAddress = issuer.trim();
    if (!/^G[A-Z0-9]{55}$/.test(issuerAddress)) {
      setFormError("Invalid Stellar issuer public key.");
      return;
    }
    if (!/^[A-Z0-9]{1,12}$/.test(code)) {
      setFormError("Invalid Stellar asset code.");
      return;
    }
    if (!publicKey) {
      setFormError("No active wallet account is available.");
      return;
    }
    setFormError("");
    await dispatch(addAccountTrustline({ publicKey, data: { assetCode: code, assetIssuer: issuerAddress, limit: "100000000" } }));
  };

  const removeTrustline = (item: TrustlineItem) => {
    onRemoveTrustline?.(item.assetCode);
  };

  const getExplorerUrl = (item: TrustlineItem) => {
    const issuerAddress = item.assetIssuer ?? item.issuer;
    const network = getStellarNetwork() === "testnet" ? "testnet" : "public";
    return `https://stellar.expert/explorer/${network}/asset/${encodeURIComponent(item.assetCode)}-${encodeURIComponent(issuerAddress)}`;
  };

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900/40 p-5 text-gray-100 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-semibold text-gray-100">Asset Trustlines</h3><label className="text-xs text-gray-400">Group assets<select aria-label="Group assets" value={groupMode} onChange={(event) => setGroupMode(event.target.value as AssetGroupMode)} className="ml-2 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-white"><option value="none">No grouping</option><option value="issuer">By issuer</option><option value="category">By my category</option></select></label></div>

      <div className="mt-4 flex flex-wrap gap-2">
        {POPULAR_ASSETS.map((item) => <button key={item.code} type="button" onClick={() => { setAssetCode(item.code); setIssuer(item.issuer); }} className="rounded-full border border-gray-700 px-3 py-1 text-xs text-gray-300 hover:text-white">{item.name}</button>)}
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <input aria-label="Asset code" placeholder="Asset Code (e.g. USDC)" value={assetCode} onChange={(event) => setAssetCode(event.target.value)} className="rounded border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-white" />
        <input aria-label="Issuer public address" placeholder="Issuer Public Address (G... 56 characters)" value={issuer} onChange={(event) => setIssuer(event.target.value)} className="rounded border border-gray-700 bg-gray-950 px-3 py-2 font-mono text-sm text-white" />
        <button type="button" onClick={() => void submitTrustline()} className="rounded bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-500">Add Trustline</button>
      </div>
      {formError && <p role="alert" className="mt-2 text-sm text-red-300">{formError}</p>}

      {visibleTrustlines.length === 0 ? <p className="mt-4 text-sm text-gray-400">No Custom Trustlines Established</p> : (
        <div className="mt-4 space-y-5">{grouped.map(([label, items]) => <section key={label} aria-label={label}>{groupMode !== "none" && <h4 className="mb-2 text-xs uppercase text-gray-400">{label}</h4>}<div className="space-y-3">{items.map((item) => {
          const issuerAddress = item.assetIssuer ?? item.issuer;
          const key = getAssetMetadataKey(item.assetCode, issuerAddress);
          const snapshot = snapshots[key];
          const isHidden = hidden.includes(`${item.assetCode}:${issuerAddress}`);
          return <div key={key} className="rounded-lg border border-gray-800 bg-gray-900/80 p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><span className="font-medium text-gray-200">{item.assetCode}</span><p className="text-xs text-gray-400">Issuer: {issuerAddress}</p><p className="mt-1 text-xs text-gray-400">Balance: {item.balance}</p><p className="mt-1 text-xs text-gray-500">{formatRefreshed(snapshot?.refreshedAt)}</p></div><div className="flex flex-wrap gap-1"><button type="button" aria-label={`View ${item.assetCode} asset details`} onClick={() => setDetails(item)} className="rounded p-2 text-gray-400 hover:text-white"><Info aria-hidden="true" className="h-4 w-4" /></button><button type="button" aria-label={`Refresh ${item.assetCode} metadata`} onClick={() => refresh(item)} className="rounded p-2 text-gray-400 hover:text-white"><RefreshCw aria-hidden="true" className="h-4 w-4" /></button><button type="button" onClick={() => setSelectedForRemoval(item)} className="rounded p-2 text-xs text-red-300 hover:text-red-200">Remove</button>{isHidden ? <button type="button" aria-label={`Show ${item.assetCode} asset`} onClick={() => showAsset(item)}>Show</button> : <button type="button" aria-label={`Hide ${item.assetCode} asset`} onClick={() => hideAsset(item)} className="rounded p-2 text-xs text-gray-400 hover:text-white">Hide</button>}</div></div>{groupMode === "category" && <div className="mt-3 flex gap-2"><input aria-label={`Category for ${item.assetCode}`} value={categoryDrafts[key] ?? userGroups[key] ?? ""} onChange={(event) => setCategoryDrafts((current) => ({ ...current, [key]: event.target.value }))} placeholder="e.g. Stablecoins" className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-xs text-white" /><button type="button" onClick={() => setUserGroups(saveAssetUserGroup(key, categoryDrafts[key] ?? userGroups[key] ?? ""))} className="text-xs text-blue-300">Save category</button></div>}</div>;
        })}</div></section>)}</div>)}

      {hidden.length > 0 && <p role="status" className="mt-3 text-xs text-amber-300">Hidden from wallet summaries; trustline retained.</p>}

      {selectedForRemoval && (
        Number(selectedForRemoval.balance) > 0 ? (
          <p role="alert" className="mt-4 text-sm text-amber-300">Cannot remove trustline for {selectedForRemoval.assetCode}: you have a remaining balance of {selectedForRemoval.balance} {selectedForRemoval.assetCode}. You must send or exchange it before removal.</p>
        ) : (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Confirm trustline removal">
            <TrustlineRemovalExplanation assetCode={selectedForRemoval.assetCode} issuer={selectedForRemoval.assetIssuer ?? selectedForRemoval.issuer} currentBalance={selectedForRemoval.balance} reserveRebate="0.5000000" onCancel={() => setSelectedForRemoval(null)} onConfirm={() => {
              removeTrustline(selectedForRemoval);
              const issuerAddress = selectedForRemoval.assetIssuer ?? selectedForRemoval.issuer;
              if (publicKey) void dispatch(removeAccountTrustline({ publicKey, assetCode: selectedForRemoval.assetCode, assetIssuer: issuerAddress }));
              setSelectedForRemoval(null);
            }} />
          </div>
        )
      )}

      {details && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"><section role="dialog" aria-modal="true" aria-labelledby="asset-details-title" className="w-full max-w-lg rounded-lg border border-gray-700 bg-gray-950 p-5"><div className="flex justify-between"><h2 id="asset-details-title" className="text-lg font-semibold">{details.assetCode} asset details</h2><button type="button" onClick={() => setDetails(null)} className="text-sm text-gray-400">Close</button></div><dl className="mt-4 space-y-3 text-sm"><div><dt className="text-gray-400">Issuer</dt><dd className="break-all font-mono">{details.assetIssuer ?? details.issuer}</dd></div><div><dt className="text-gray-400">Asset code</dt><dd>{details.assetCode}</dd></div><div><dt className="text-gray-400">Network</dt><dd>{getStellarNetwork() === "testnet" ? "Stellar Testnet" : getStellarNetwork() === "mainnet" ? "Stellar Mainnet" : "Network unknown"}</dd></div><div><dt className="text-gray-400">Trustline state</dt><dd>Established · Balance {details.balance}</dd></div><div><dt className="text-gray-400">Metadata freshness</dt><dd>{formatRefreshed(snapshots[getAssetMetadataKey(details.assetCode, details.assetIssuer ?? details.issuer)]?.refreshedAt)}</dd></div></dl><a href={getExplorerUrl(details)} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm text-blue-300"><ExternalLink aria-hidden="true" className="h-4 w-4" /> Open asset on Stellar Expert</a></section></div>
      )}
    </div>
  );
}

export default TrustlinesPanel;
