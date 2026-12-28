"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Code2,
  Download,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { VaultAnalytics } from "@/types/database";
import { formatRelativeTime } from "@/lib/format";

interface AnalyticsTabProps {
  vaultId: string;
  vaultName: string;
  onOpenKnowledge: () => void;
}

export function AnalyticsTab({
  vaultId,
  vaultName,
  onOpenKnowledge,
}: AnalyticsTabProps) {
  const [analytics, setAnalytics] = useState<VaultAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/vaults/${vaultId}/analytics`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to load analytics.");
      }
      setAnalytics(data.analytics as VaultAnalytics);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load analytics.");
    } finally {
      setLoading(false);
    }
  }, [vaultId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/vaults/${vaultId}/analytics`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to load analytics.");
        return data.analytics as VaultAnalytics;
      })
      .then((result) => {
        if (active) setAnalytics(result);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load analytics."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [vaultId]);

  const exportLeadsCsv = () => {
    if (!analytics?.leads.length) return;
    const header = "email,captured_at,session_id\n";
    const rows = analytics.leads
      .map(
        (l) =>
          `"${l.email.replace(/"/g, '""')}","${l.created_at}","${(l.session_id ?? "").replace(/"/g, '""')}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${vaultName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-leads.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !analytics) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-zinc-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-400" />
        Loading vault analytics...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
            Analytics · {vaultName}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-400">
            Embed engagement, top visitor questions, knowledge gaps below{" "}
            <span className="font-mono text-xs text-zinc-300">0.72</span> similarity, and captured leads.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchAnalytics()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-cyan-500/40 hover:text-cyan-200 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Embed Messages</span>
            <MessageSquare className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2.5 text-3xl font-semibold tracking-tight text-zinc-50">
            {analytics?.totalEmbedMessages ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>API Queries</span>
            <Code2 className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2.5 text-3xl font-semibold tracking-tight text-zinc-50">
            {analytics?.totalApiQueries ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Captured Leads</span>
            <Mail className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2.5 text-3xl font-semibold tracking-tight text-emerald-400">
            {analytics?.totalLeads ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Knowledge Gaps</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2.5 text-3xl font-semibold tracking-tight text-amber-400">
            {analytics?.knowledgeGapCount ?? 0}
          </p>
        </div>
      </div>

      {/* Top Questions & Knowledge Gaps */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top Visitor Questions */}
        <section className="rounded-2xl border border-zinc-800 bg-[#18181B] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-zinc-800 px-5 py-3.5">
            <BarChart3 className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Top Visitor &amp; API Questions
            </h3>
          </div>
          {!analytics?.topQuestions.length ? (
            <p className="px-5 py-10 text-center text-xs text-zinc-500">
              No embed or REST API questions recorded for this vault yet.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800/70">
              {analytics.topQuestions.map((q) => (
                <li
                  key={q.query}
                  className="flex items-start justify-between gap-3 px-5 py-3 text-xs"
                >
                  <span className="text-zinc-200 leading-relaxed">{q.query}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    {q.avgSimilarity !== null && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                          q.avgSimilarity < 0.72
                            ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                            : "bg-emerald-500/10 text-emerald-300 border border-emerald-500/25"
                        }`}
                      >
                        {q.avgSimilarity.toFixed(2)}
                      </span>
                    )}
                    <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                      {q.count}×
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Knowledge Gaps (< 0.72 similarity) */}
        <section className="rounded-2xl border border-amber-500/25 bg-[#18181B] overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-zinc-100">
                Knowledge Gaps (&lt; 0.72)
              </h3>
            </div>
            <button
              type="button"
              onClick={onOpenKnowledge}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add docs
            </button>
          </div>
          {!analytics?.knowledgeGaps.length ? (
            <p className="px-5 py-10 text-center text-xs text-zinc-500">
              No low-confidence queries flagged yet. Great coverage!
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800/70 max-h-[320px] overflow-y-auto">
              {analytics.knowledgeGaps.map((gap) => (
                <li key={gap.id} className="px-5 py-3 text-xs space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-zinc-200">{gap.query}</span>
                    <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                      {gap.top_similarity !== null
                        ? `${gap.top_similarity.toFixed(2)}`
                        : "no match"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                    <span className="uppercase">{gap.source}</span>
                    {gap.visitor_email && (
                      <>
                        <span>·</span>
                        <span>{gap.visitor_email}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{formatRelativeTime(gap.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Captured Leads */}
      <section className="rounded-2xl border border-zinc-800 bg-[#18181B] overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Captured Leads ({analytics?.leads.length ?? 0})
            </h3>
          </div>
          {analytics?.leads && analytics.leads.length > 0 && (
            <button
              type="button"
              onClick={exportLeadsCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#09090B] px-3 py-1 text-[11px] font-medium text-zinc-200 hover:border-cyan-500/40 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </button>
          )}
        </div>
        {!analytics?.leads.length ? (
          <p className="px-5 py-10 text-center text-xs text-zinc-500">
            Enable &ldquo;Require visitor email before chatting&rdquo; in Embed Widget
            settings to capture leads here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead className="border-b border-zinc-800 bg-[#111114] text-zinc-400">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Email</th>
                  <th className="px-4 py-2.5 font-medium">Session</th>
                  <th className="px-4 py-2.5 font-medium">Captured</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {analytics.leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[#1E1E22]">
                    <td className="px-5 py-3 font-medium text-zinc-100">
                      {lead.email}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">
                      {lead.session_id ? lead.session_id.slice(0, 12) : "—"}
                    </td>
                    <td className="px-4 py-3 text-zinc-400">
                      {formatRelativeTime(lead.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
