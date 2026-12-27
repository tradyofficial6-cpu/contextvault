"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CreditCard,
  DollarSign,
  MessageSquare,
  Search,
  Shield,
  Users,
} from "lucide-react";
import { ContextVaultLogo } from "@/components/logo";
import { formatNumber, formatRelativeTime } from "@/lib/format";

export interface AdminUserRow {
  id: string;
  email: string;
  full_name: string | null;
  plan: "free" | "pro";
  messages_used: number;
  message_limit: number;
  is_admin: boolean;
  created_at: string;
  source_count: number;
  conversation_count: number;
}

export interface AdminConversationRow {
  id: string;
  title: string;
  user_email: string;
  is_embed: boolean;
  updated_at: string;
}

interface AdminDashboardProps {
  totalUsers: number;
  proUsers: number;
  estimatedMrr: number;
  totalConversations: number;
  users: AdminUserRow[];
  recentActivity: AdminConversationRow[];
}

export function AdminDashboard({
  totalUsers,
  proUsers,
  estimatedMrr,
  totalConversations,
  users,
  recentActivity,
}: AdminDashboardProps) {
  const [query, setQuery] = useState("");
  const [planFilter, setPlanFilter] = useState<"all" | "free" | "pro">("all");

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (planFilter !== "all" && u.plan !== planFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.full_name ?? "").toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [users, query, planFilter]);

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <ContextVaultLogo size={26} />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">
              <Shield className="h-3 w-3" />
              Admin
            </span>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Workspace
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Platform Overview
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Real-time SaaS metrics across all ContextVault tenants.
          </p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Total Users</span>
              <Users className="h-4 w-4 text-cyan-400" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-zinc-50">
              {formatNumber(totalUsers)}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Active Pro Subscriptions</span>
              <CreditCard className="h-4 w-4 text-cyan-400" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-zinc-50">
              {formatNumber(proUsers)}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Estimated MRR</span>
              <DollarSign className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-emerald-400">
              ${formatNumber(estimatedMrr)}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#18181B] p-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Total Conversations</span>
              <MessageSquare className="h-4 w-4 text-cyan-400" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-zinc-50">
              {formatNumber(totalConversations)}
            </p>
          </div>
        </div>

        {/* Users Table */}
        <section className="rounded-2xl border border-zinc-800 bg-[#18181B] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
            <h2 className="text-sm font-semibold text-zinc-100">
              Users ({filteredUsers.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search email or name..."
                  className="w-56 rounded-lg border border-zinc-800 bg-[#09090B] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
                />
              </div>

              <div className="flex items-center rounded-lg border border-zinc-800 bg-[#09090B] p-0.5 text-xs">
                {(["all", "free", "pro"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setPlanFilter(tier)}
                    className={`rounded-md px-2.5 py-1 capitalize transition-colors cursor-pointer ${
                      planFilter === tier
                        ? "bg-cyan-500/15 text-cyan-300"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-zinc-800 bg-[#111114] text-zinc-400">
                <tr>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium">Usage</th>
                  <th className="px-4 py-3 font-medium">Sources</th>
                  <th className="px-4 py-3 font-medium">Chats</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-8 text-center text-zinc-500"
                    >
                      No users match your search.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const pct = Math.min(
                      100,
                      Math.round((u.messages_used / Math.max(u.message_limit, 1)) * 100)
                    );
                    return (
                      <tr key={u.id} className="hover:bg-[#1E1E22]">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-zinc-100">
                              {u.full_name || "Unnamed User"}
                            </span>
                            {u.is_admin && (
                              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                                admin
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500">{u.email}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              u.plan === "pro"
                                ? "border border-cyan-500/35 bg-cyan-500/15 text-cyan-300"
                                : "border border-zinc-700 bg-zinc-900 text-zinc-400"
                            }`}
                          >
                            {u.plan}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                              <div
                                className={`h-full rounded-full ${
                                  pct >= 90 ? "bg-amber-400" : "bg-cyan-500"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-zinc-300">
                              {u.messages_used}/{u.message_limit}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-zinc-300">
                          {u.source_count}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-zinc-300">
                          {u.conversation_count}
                        </td>
                        <td className="px-4 py-3.5 text-zinc-400">
                          {formatRelativeTime(u.created_at)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Conversation Activity */}
        <section className="rounded-2xl border border-zinc-800 bg-[#18181B]">
          <div className="border-b border-zinc-800 px-5 py-4">
            <h2 className="text-sm font-semibold text-zinc-100">
              Recent Conversation Activity
            </h2>
          </div>
          {recentActivity.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-zinc-500">
              No conversations recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800/70">
              {recentActivity.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-zinc-200">{item.title}</span>
                    <span className="mx-2 text-zinc-600">·</span>
                    <span className="text-zinc-400">{item.user_email}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {item.is_embed && (
                      <span className="rounded-full border border-zinc-700 bg-[#09090B] px-2 py-0.5 text-[10px] text-zinc-400">
                        embed widget
                      </span>
                    )}
                    <span className="text-zinc-500">
                      {formatRelativeTime(item.updated_at)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
