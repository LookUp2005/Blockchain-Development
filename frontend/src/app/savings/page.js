"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  loadSavingsDashboard,
  subscribeToChainUpdates,
} from "@/lib/savings";
import SummaryCards from "@/components/savings/SummaryCards";
import GroupSelector from "@/components/savings/GroupSelector";
import BalanceChart from "@/components/savings/BalanceChart";
import MemberBreakdown from "@/components/savings/MemberBreakdown";
import ContributionHistory from "@/components/savings/ContributionHistory";
import WithdrawalList from "@/components/savings/WithdrawalList";
import ThemeToggle, { useTheme } from "@/components/savings/ThemeToggle";
import { formatEth, formatDate, shortAddress } from "@/components/savings/format";

function Panel({ title, children, className = "" }) {
  return (
    <section className={`rounded-xl bg-white dark:bg-gray-900 p-5 shadow-sm dark:ring-1 dark:ring-gray-800 ${className}`}>
      <h2 className="mb-4 text-lg font-bold text-gray-900 dark:text-gray-100">{title}</h2>
      {children}
    </section>
  );
}

function Notice({ tone = "info", children }) {
  const tones = {
    info: "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 dark:ring-1 dark:ring-gray-800",
    error: "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 ring-1 ring-red-200 dark:ring-red-900",
  };
  return (
    <div className={`rounded-xl p-6 text-center shadow-sm ${tones[tone]}`}>
      {children}
    </div>
  );
}

export default function SavingsDashboardPage() {
  const router = useRouter();
  const [theme, setTheme] = useTheme();
  const [walletAddress, setWalletAddress] = useState(null);
  const [status, setStatus] = useState("checking"); // checking | no-wallet | loading | ready | error
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const loadingRef = useRef(false);

  // 1. Check login + linked wallet
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/me");
        if (!response.ok) {
          router.replace("/login");
          return;
        }
        const result = await response.json();
        if (!result.user.walletAddress) {
          setStatus("no-wallet");
          return;
        }
        setWalletAddress(result.user.walletAddress);
        setStatus("loading");
      } catch {
        router.replace("/login");
      }
    }
    checkSession();
  }, [router]);

  // 2. Load data from the chain. State is only set in the promise
  //    callbacks, never synchronously (keeps effects cascade-free).
  const load = useCallback(() => {
    if (!walletAddress || loadingRef.current) return Promise.resolve();
    loadingRef.current = true;

    return loadSavingsDashboard(walletAddress)
      .then(
        (result) => {
          setData(result);
          setError("");
          setStatus("ready");
          setLastUpdated(new Date());
          setSelectedId((current) =>
            result.groups.some((g) => g.id === current)
              ? current
              : result.groups[0]?.id ?? null
          );
        },
        (err) => {
          console.error("Savings dashboard load failed:", err);
          setError(err.message || "Unable to load savings data.");
          setStatus("error");
        }
      )
      .finally(() => {
        loadingRef.current = false;
      });
  }, [walletAddress]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  useEffect(() => {
    if (walletAddress) load();
  }, [walletAddress, load]);

  // 3. Live updates: reload when a new block is mined (only while healthy)
  useEffect(() => {
    if (status !== "ready") return;
    let timer;
    const unsubscribe = subscribeToChainUpdates(() => {
      clearTimeout(timer);
      timer = setTimeout(load, 500);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [status, load]);

  const group = data?.groups.find((g) => g.id === selectedId);

  return (
    <main
      data-theme={theme}
      className="min-h-screen bg-gray-100 px-4 py-8 sm:px-8 dark:bg-gray-950 dark:[color-scheme:dark]"
    >
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link href="/" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
              ← Back to home
            </Link>
            <h1 className="mt-1 text-3xl font-bold text-gray-900 dark:text-gray-100">
              Savings Dashboard
            </h1>
            {walletAddress && (
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Wallet{" "}
                <span className="font-mono" title={walletAddress}>
                  {shortAddress(walletAddress)}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <ThemeToggle theme={theme} onChange={setTheme} />
            {walletAddress && (
              <>
                {lastUpdated && (
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Updated {lastUpdated.toLocaleTimeString()}
                  </span>
                )}
                <button
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900"
                >
                  {refreshing ? "Refreshing..." : "Refresh"}
                </button>
              </>
            )}
          </div>
        </header>

        {(status === "checking" || status === "loading") && (
          <Notice>Loading savings data...</Notice>
        )}

        {status === "no-wallet" && (
          <Notice>
            <p className="font-semibold text-gray-900 dark:text-gray-100">No wallet linked yet</p>
            <p className="mt-1 text-sm">
              Link your MetaMask wallet on the{" "}
              <Link href="/" className="text-blue-600 dark:text-blue-400 hover:underline">
                home page
              </Link>{" "}
              to see your savings.
            </p>
          </Notice>
        )}

        {status === "error" && (
          <Notice tone="error">
            <p className="font-semibold">Couldn&apos;t load savings data</p>
            <p className="mt-1 text-sm">{error}</p>
          </Notice>
        )}

        {status === "ready" && data && (
          <>
            <SummaryCards summary={data.summary} />

            {data.groups.length === 0 ? (
              <Notice>
                <p className="font-semibold text-gray-900 dark:text-gray-100">
                  You&apos;re not in any savings groups yet
                </p>
                <p className="mt-1 text-sm">
                  Create or join a group on the{" "}
                  <Link href="/" className="text-blue-600 dark:text-blue-400 hover:underline">
                    home page
                  </Link>
                  .
                </p>
              </Notice>
            ) : (
              <>
                <GroupSelector
                  groups={data.groups}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                />

                {group && (
                  <div className="grid gap-6 lg:grid-cols-3">
                    <Panel title={group.name} className="lg:col-span-2">
                      <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
                        <span>
                          Balance{" "}
                          <strong className="text-gray-900 dark:text-gray-100 tabular-nums">
                            {formatEth(group.totalSavings)}
                          </strong>
                        </span>
                        <span>
                          You put in{" "}
                          <strong className="text-gray-900 dark:text-gray-100 tabular-nums">
                            {formatEth(group.myContributed)}
                          </strong>{" "}
                          ({group.myShare}%)
                        </span>
                        <span>
                          {group.memberCount} members · created{" "}
                          {formatDate(group.createdAt)}
                        </span>
                      </div>
                      <BalanceChart history={group.balanceHistory} />
                    </Panel>

                    <Panel title="Members">
                      <MemberBreakdown members={group.members} />
                    </Panel>

                    <Panel title="Contributions" className="lg:col-span-2">
                      <ContributionHistory contributions={group.contributions} />
                    </Panel>

                    <Panel title="Withdrawals">
                      <p className="-mt-2 mb-3 text-xs text-gray-500 dark:text-gray-400">
                        Needs {group.neededApprovals} of {group.memberCount}{" "}
                        approvals.{" "}
                        <Link href="/withdrawals" className="text-blue-600 dark:text-blue-400 hover:underline">
                          Vote / request →
                        </Link>
                      </p>
                      <WithdrawalList withdrawals={group.withdrawals} />
                    </Panel>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
