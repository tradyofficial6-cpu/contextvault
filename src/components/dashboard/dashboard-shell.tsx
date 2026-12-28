"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Code2,
  Database,
  FolderPlus,
  Layers,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ContextVaultLogo } from "@/components/logo";
import { ChatTab } from "@/components/dashboard/chat-tab";
import { KnowledgeTab } from "@/components/dashboard/knowledge-tab";
import { EmbedTab } from "@/components/dashboard/embed-tab";
import { AnalyticsTab } from "@/components/dashboard/analytics-tab";
import { PromptLibraryModal } from "@/components/dashboard/prompt-library-modal";
import { SettingsModal } from "@/components/dashboard/settings-modal";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";
import type {
  ByokSettingsSummary,
  ChatMessage,
  Conversation,
  KnowledgeSource,
  Profile,
  SavedPrompt,
  Vault,
} from "@/types/database";

type WorkspaceTab = "chat" | "knowledge" | "embed" | "analytics";

interface DashboardShellProps {
  initialProfile: Profile;
  initialVaults: Vault[];
  initialConversations: Conversation[];
  initialMessages: ChatMessage[];
  initialSources: KnowledgeSource[];
  initialPrompts: SavedPrompt[];
  initialByok: ByokSettingsSummary;
  adminConfigured: boolean;
  banner?: "upgraded" | "canceled" | null;
}

export function DashboardShell({
  initialProfile,
  initialVaults,
  initialConversations,
  initialMessages,
  initialSources,
  initialPrompts,
  initialByok,
  adminConfigured,
  banner = null,
}: DashboardShellProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [vaults, setVaults] = useState<Vault[]>(initialVaults);
  const [activeVaultId, setActiveVaultId] = useState<string>(
    initialVaults[0]?.id ?? ""
  );
  const [allConversations, setAllConversations] =
    useState<Conversation[]>(initialConversations);
  const [allSources, setAllSources] =
    useState<KnowledgeSource[]>(initialSources);
  const [prompts, setPrompts] = useState<SavedPrompt[]>(initialPrompts);
  const [byok, setByok] = useState<ByokSettingsSummary>(initialByok);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const activeVault =
    vaults.find((v) => v.id === activeVaultId) ?? vaults[0];

  const vaultConversations = useMemo(
    () => allConversations.filter((c) => c.vault_id === activeVault?.id),
    [allConversations, activeVault]
  );

  const vaultSources = useMemo(
    () => allSources.filter((s) => s.vault_id === activeVault?.id),
    [allSources, activeVault]
  );

  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialConversations.find((c) => c.vault_id === initialVaults[0]?.id)?.id ??
      null
  );
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [systemPrompt, setSystemPrompt] = useState<string>(
    initialConversations.find((c) => c.vault_id === initialVaults[0]?.id)
      ?.system_prompt ?? DEFAULT_SYSTEM_PROMPT
  );
  const [draftInput, setDraftInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [vaultMenuOpen, setVaultMenuOpen] = useState(false);
  const [createVaultOpen, setCreateVaultOpen] = useState(false);
  const [newVaultName, setNewVaultName] = useState("");
  const [newVaultDesc, setNewVaultDesc] = useState("");
  const [creatingVault, setCreatingVault] = useState(false);
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<"keys" | "byok">(
    "keys"
  );
  const [upgrading, setUpgrading] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(
    banner === "upgraded"
      ? {
          type: "success",
          text: "Welcome to ContextVault Pro! Your limit will update to 2,000 messages/month once Stripe confirms the webhook.",
        }
      : banner === "canceled"
        ? {
            type: "info",
            text: "Stripe Checkout was canceled. You remain on your current plan.",
          }
        : null
  );

  const usagePercent = Math.min(
    100,
    Math.round(
      (profile.messages_used / Math.max(profile.message_limit, 1)) * 100
    )
  );

  const switchVault = (vault: Vault) => {
    setActiveVaultId(vault.id);
    setVaultMenuOpen(false);
    const nextConvs = allConversations.filter((c) => c.vault_id === vault.id);
    const first = nextConvs[0];
    if (first) {
      void selectConversation(first);
    } else {
      setActiveConvId(null);
      setMessages([]);
      setSystemPrompt(vault.widget_system_prompt || DEFAULT_SYSTEM_PROMPT);
    }
  };

  const handleCreateVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVaultName.trim()) return;
    setCreatingVault(true);
    setNotice(null);
    try {
      const res = await fetch("/api/vaults", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newVaultName.trim(),
          description: newVaultDesc.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create vault.");
      const created = data.vault as Vault;
      setVaults((prev) => [...prev, created]);
      setActiveVaultId(created.id);
      setActiveConvId(null);
      setMessages([]);
      setSystemPrompt(created.widget_system_prompt || DEFAULT_SYSTEM_PROMPT);
      setNewVaultName("");
      setNewVaultDesc("");
      setCreateVaultOpen(false);
      setVaultMenuOpen(false);
      setActiveTab("knowledge");
      setNotice({
        type: "success",
        text: `Created vault "${created.name}". Upload docs or URLs to populate it.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to create vault.",
      });
    } finally {
      setCreatingVault(false);
    }
  };

  const handleDeleteVault = async (vault: Vault) => {
    if (vaults.length <= 1) {
      setNotice({
        type: "error",
        text: "You must keep at least one Vault in your workspace.",
      });
      return;
    }
    const confirmed = window.confirm(
      `Delete vault "${vault.name}" along with all its indexed sources, chunks, chats, analytics, and leads?`
    );
    if (!confirmed) return;

    const res = await fetch(`/api/vaults/${vault.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice({ type: "error", text: data.error || "Could not delete vault." });
      return;
    }

    const remaining = vaults.filter((v) => v.id !== vault.id);
    setVaults(remaining);
    setAllSources((prev) => prev.filter((s) => s.vault_id !== vault.id));
    setAllConversations((prev) => prev.filter((c) => c.vault_id !== vault.id));
    if (activeVaultId === vault.id && remaining[0]) {
      switchVault(remaining[0]);
    }
  };

  const selectConversation = async (conv: Conversation) => {
    setActiveConvId(conv.id);
    setSystemPrompt(conv.system_prompt);
    setActiveTab("chat");
    setSidebarOpen(false);
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/conversations/${conv.id}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages ?? []);
        if (data.conversation?.system_prompt) {
          setSystemPrompt(data.conversation.system_prompt);
        }
      }
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setSystemPrompt(activeVault?.widget_system_prompt || DEFAULT_SYSTEM_PROMPT);
    setDraftInput("");
    setActiveTab("chat");
    setSidebarOpen(false);
  };

  const handleDeleteConversation = async (
    e: React.MouseEvent,
    id: string
  ) => {
    e.stopPropagation();
    const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    const nextAll = allConversations.filter((c) => c.id !== id);
    setAllConversations(nextAll);
    const nextInVault = nextAll.filter((c) => c.vault_id === activeVault?.id);
    if (activeConvId === id) {
      if (nextInVault[0]) {
        void selectConversation(nextInVault[0]);
      } else {
        handleNewChat();
      }
    }
  };

  const handleSaveSystemPrompt = async (): Promise<boolean> => {
    if (!activeConvId) return false;
    const res = await fetch(`/api/conversations/${activeConvId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ system_prompt: systemPrompt }),
    });
    if (!res.ok) return false;
    setAllConversations((prev) =>
      prev.map((c) =>
        c.id === activeConvId ? { ...c, system_prompt: systemPrompt } : c
      )
    );
    return true;
  };

  const handleConversationCreated = (id: string, title: string) => {
    if (!activeVault) return;
    setActiveConvId(id);
    setAllConversations((prev) => {
      const exists = prev.find((c) => c.id === id);
      if (exists) {
        return [
          {
            ...exists,
            title: exists.title === "New Conversation" ? title : exists.title,
            system_prompt: systemPrompt,
            updated_at: new Date().toISOString(),
          },
          ...prev.filter((c) => c.id !== id),
        ];
      }
      const created: Conversation = {
        id,
        vault_id: activeVault.id,
        user_id: profile.id,
        title,
        system_prompt: systemPrompt,
        is_embed: false,
        visitor_session_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      return [created, ...prev];
    });
  };

  const handleUpgrade = async () => {
    setUpgrading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: "error",
          text:
            data.error ||
            "Could not launch Stripe Checkout. Verify Stripe keys in environment variables.",
        });
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      setNotice({
        type: "error",
        text: "Network error while starting checkout.",
      });
    } finally {
      setUpgrading(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#111114]">
      {/* Brand + Vault Switcher + New Chat */}
      <div className="border-b border-zinc-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <Link href="/" className="focus:outline-none">
            <ContextVaultLogo size={26} />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Multi-Vault Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setVaultMenuOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#18181B] px-3 py-2 text-left text-xs transition-colors hover:border-cyan-500/40"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <span className="truncate font-medium text-zinc-100">
                {activeVault?.name ?? "Default Vault"}
              </span>
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform ${
                vaultMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {vaultMenuOpen && (
            <div className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-xl border border-zinc-700 bg-[#18181B] p-1.5 shadow-xl">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Your Vaults ({vaults.length})
              </p>
              <div className="max-h-44 space-y-0.5 overflow-y-auto">
                {vaults.map((v) => {
                  const isCurrent = v.id === activeVault?.id;
                  return (
                    <div
                      key={v.id}
                      className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-xs ${
                        isCurrent
                          ? "bg-cyan-500/15 text-cyan-200"
                          : "text-zinc-300 hover:bg-zinc-800/80"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => switchVault(v)}
                        className="flex-1 cursor-pointer truncate text-left"
                      >
                        {v.name}
                      </button>
                      {vaults.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteVault(v)}
                          aria-label={`Delete vault ${v.name}`}
                          className="ml-1 cursor-pointer rounded p-0.5 text-zinc-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setVaultMenuOpen(false);
                  setCreateVaultOpen(true);
                }}
                className="mt-1 flex w-full cursor-pointer items-center gap-1.5 rounded-lg border-t border-zinc-800 px-2 pb-1 pt-2 text-xs font-medium text-cyan-400 hover:text-cyan-300"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Create New Vault
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-cyan-400"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </button>
      </div>

      {/* Conversations & Saved Prompts */}
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        <div>
          <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Conversations
          </p>
          <div className="mt-2 space-y-0.5">
            {vaultConversations.length === 0 ? (
              <p className="px-2 py-2 text-xs text-zinc-500">
                No chats in this vault yet.
              </p>
            ) : (
              vaultConversations.map((conv) => {
                const active = activeConvId === conv.id && activeTab === "chat";
                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => void selectConversation(conv)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void selectConversation(conv);
                    }}
                    className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                      active
                        ? "border border-cyan-500/25 bg-cyan-500/10 text-cyan-200"
                        : "border border-transparent text-zinc-400 hover:bg-[#18181B] hover:text-zinc-100"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      <span className="truncate">{conv.title}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteConversation(e, conv.id)}
                      aria-label={`Delete ${conv.title}`}
                      className="cursor-pointer rounded p-0.5 text-zinc-500 opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Saved Prompts quick insert */}
        <div>
          <div className="flex items-center justify-between px-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Saved Prompts
            </p>
            <button
              type="button"
              onClick={() => setPromptModalOpen(true)}
              className="cursor-pointer text-[11px] font-medium text-cyan-400 hover:text-cyan-300"
            >
              Manage
            </button>
          </div>
          <div className="mt-2 space-y-1">
            {prompts.length === 0 ? (
              <button
                type="button"
                onClick={() => setPromptModalOpen(true)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-800 px-2.5 py-2 text-xs text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Create saved prompt
              </button>
            ) : (
              prompts.slice(0, 4).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDraftInput(p.prompt);
                    setActiveTab("chat");
                    setSidebarOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-400 transition-colors hover:bg-[#18181B] hover:text-cyan-200"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-cyan-500/70" />
                  <span className="truncate">{p.title}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Usage Meter & Account */}
      <div className="space-y-3 border-t border-zinc-800 p-4">
        <div className="rounded-xl border border-zinc-800 bg-[#18181B] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-300">Monthly usage</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                byok.byok_active
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-700 bg-[#09090B] text-cyan-300"
              }`}
            >
              {byok.byok_active ? "BYOK" : profile.plan}
            </span>
          </div>

          {byok.byok_active ? (
            <p className="mt-2 text-[11px] leading-relaxed text-emerald-300/90">
              Routing via your <strong>{byok.preferred_provider}</strong> key — free
              quota bypassed.
            </p>
          ) : (
            <>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    usagePercent >= 90 ? "bg-amber-400" : "bg-cyan-500"
                  }`}
                  style={{ width: `${usagePercent}%` }}
                />
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-zinc-400">
                {profile.messages_used} / {profile.message_limit} messages
              </p>
            </>
          )}

          {profile.plan !== "pro" && !byok.byok_active && (
            <button
              type="button"
              onClick={() => void handleUpgrade()}
              disabled={upgrading}
              className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
            >
              {upgrading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Upgrade to Pro ($19/mo)
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <p className="truncate font-medium text-zinc-200">
              {profile.full_name || profile.email.split("@")[0]}
            </p>
            <p className="truncate text-[11px] text-zinc-500">{profile.email}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {profile.is_admin && (
              <Link
                href="/admin"
                title="Admin Dashboard"
                className="rounded-lg p-1.5 text-cyan-400 hover:bg-cyan-500/10"
              >
                <Shield className="h-4 w-4" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setSettingsInitialTab("keys");
                setSettingsModalOpen(true);
              }}
              title="Settings (API Keys & BYOK)"
              aria-label="Open settings"
              className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign out"
              aria-label="Sign out"
              className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#09090B] text-[#F4F4F5]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 border-r border-zinc-800 md:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 border-r border-zinc-800">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Tab Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-zinc-800 bg-[#09090B] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="cursor-pointer rounded-lg border border-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-900 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav
              aria-label="Workspace views"
              className="flex items-center gap-1 overflow-x-auto rounded-xl border border-zinc-800 bg-[#111114] p-1"
            >
              {[
                { id: "chat" as const, label: "Chat", icon: MessageSquare },
                {
                  id: "knowledge" as const,
                  label: "Knowledge Base",
                  icon: Database,
                  count: vaultSources.length,
                },
                { id: "embed" as const, label: "Embed", icon: Code2 },
                { id: "analytics" as const, label: "Analytics", icon: BarChart3 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                      active
                        ? "border border-cyan-500/30 bg-[#18181B] text-cyan-300"
                        : "border border-transparent text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{tab.label}</span>
                    {typeof tab.count === "number" && (
                      <span className="rounded bg-zinc-800 px-1.5 py-0.2 font-mono text-[10px] text-zinc-300">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSettingsInitialTab("keys");
                setSettingsModalOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-cyan-500/40 hover:text-cyan-200"
            >
              <Settings className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setPromptModalOpen(true)}
              className="hidden cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white lg:inline-flex"
            >
              <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
              Prompts
            </button>
          </div>
        </header>

        {/* Notice banner */}
        {notice && (
          <div
            className={`flex items-center justify-between gap-3 border-b px-4 py-2.5 text-xs sm:px-6 ${
              notice.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : notice.type === "error"
                  ? "border-red-500/30 bg-red-500/10 text-red-200"
                  : "border-zinc-700 bg-[#18181B] text-zinc-300"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {notice.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              {notice.text}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer p-0.5 hover:opacity-80"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Center Panel */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          {activeVault && activeTab === "chat" && (
            <ChatTab
              vaultId={activeVault.id}
              vaultName={activeVault.name}
              byokActive={byok.byok_active}
              conversationId={activeConvId}
              systemPrompt={systemPrompt}
              messages={messages}
              loadingMessages={loadingMessages}
              sourceCount={vaultSources.length}
              draftInput={draftInput}
              onDraftInputChange={setDraftInput}
              onSystemPromptChange={setSystemPrompt}
              onSaveSystemPrompt={handleSaveSystemPrompt}
              onMessagesChange={setMessages}
              onConversationCreated={handleConversationCreated}
              onUsageUpdate={(usage) =>
                setProfile((prev) => ({
                  ...prev,
                  messages_used: usage.messages_used,
                  message_limit: usage.message_limit,
                  plan: usage.plan,
                }))
              }
              onOpenKnowledge={() => setActiveTab("knowledge")}
              onOpenPrompts={() => setPromptModalOpen(true)}
              onUpgradeClick={() => void handleUpgrade()}
            />
          )}

          {activeVault && activeTab === "knowledge" && (
            <KnowledgeTab
              vaultId={activeVault.id}
              vaultName={activeVault.name}
              sources={vaultSources}
              totalAccountSources={allSources.length}
              plan={profile.plan}
              byokActive={byok.byok_active}
              onSourcesChange={(nextVaultSources) =>
                setAllSources((prev) => [
                  ...nextVaultSources,
                  ...prev.filter((s) => s.vault_id !== activeVault.id),
                ])
              }
              onUpgradeClick={() => void handleUpgrade()}
            />
          )}

          {activeVault && activeTab === "embed" && (
            <EmbedTab
              key={activeVault.id}
              vault={activeVault}
              plan={profile.plan}
              adminConfigured={adminConfigured}
              onVaultUpdate={(updated) =>
                setVaults((prev) =>
                  prev.map((v) => (v.id === updated.id ? updated : v))
                )
              }
              onUpgradeClick={() => void handleUpgrade()}
            />
          )}

          {activeVault && activeTab === "analytics" && (
            <AnalyticsTab
              key={activeVault.id}
              vaultId={activeVault.id}
              vaultName={activeVault.name}
              onOpenKnowledge={() => setActiveTab("knowledge")}
            />
          )}
        </main>
      </div>

      {/* Create New Vault Modal */}
      {createVaultOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create New Vault"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleCreateVault}
            className="w-full max-w-md space-y-4 rounded-2xl border border-zinc-800 bg-[#18181B] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">
                Create New Vault
              </h2>
              <button
                type="button"
                onClick={() => setCreateVaultOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Each vault has completely isolated documents, URLs, vector chunks,
              chats, embed settings, analytics, and captured leads.
            </p>

            <div>
              <label
                htmlFor="vault-name"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Vault name
              </label>
              <input
                id="vault-name"
                type="text"
                required
                maxLength={80}
                value={newVaultName}
                onChange={(e) => setNewVaultName(e.target.value)}
                placeholder="e.g., Support Bot or Legal Docs"
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
            </div>

            <div>
              <label
                htmlFor="vault-desc"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Description <span className="text-zinc-500">(optional)</span>
              </label>
              <input
                id="vault-desc"
                type="text"
                maxLength={240}
                value={newVaultDesc}
                onChange={(e) => setNewVaultDesc(e.target.value)}
                placeholder="Internal handbook and onboarding guides"
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateVaultOpen(false)}
                className="cursor-pointer rounded-xl border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingVault || !newVaultName.trim()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 disabled:opacity-60"
              >
                {creatingVault && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create Vault
              </button>
            </div>
          </form>
        </div>
      )}

      <PromptLibraryModal
        open={promptModalOpen}
        prompts={prompts}
        onClose={() => setPromptModalOpen(false)}
        onPromptsChange={setPrompts}
        onInsertPrompt={(text) => {
          setDraftInput(text);
          setActiveTab("chat");
        }}
      />

      {activeVault && settingsModalOpen && (
        <SettingsModal
          key={settingsInitialTab}
          open={settingsModalOpen}
          activeVaultId={activeVault.id}
          initialTab={settingsInitialTab}
          onClose={() => setSettingsModalOpen(false)}
          onByokChange={setByok}
        />
      )}
    </div>
  );
}
