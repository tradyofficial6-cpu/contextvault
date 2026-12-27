"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Code2,
  Database,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ContextVaultLogo } from "@/components/logo";
import { ChatTab } from "@/components/dashboard/chat-tab";
import { KnowledgeTab } from "@/components/dashboard/knowledge-tab";
import { EmbedTab } from "@/components/dashboard/embed-tab";
import { PromptLibraryModal } from "@/components/dashboard/prompt-library-modal";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";
import type {
  ChatMessage,
  Conversation,
  KnowledgeSource,
  Profile,
  SavedPrompt,
} from "@/types/database";

type WorkspaceTab = "chat" | "knowledge" | "embed";

interface DashboardShellProps {
  initialProfile: Profile;
  initialConversations: Conversation[];
  initialMessages: ChatMessage[];
  initialSources: KnowledgeSource[];
  initialPrompts: SavedPrompt[];
  adminConfigured: boolean;
  banner?: "upgraded" | "canceled" | null;
}

export function DashboardShell({
  initialProfile,
  initialConversations,
  initialMessages,
  initialSources,
  initialPrompts,
  adminConfigured,
  banner = null,
}: DashboardShellProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [conversations, setConversations] = useState<Conversation[]>(
    initialConversations
  );
  const [sources, setSources] = useState<KnowledgeSource[]>(initialSources);
  const [prompts, setPrompts] = useState<SavedPrompt[]>(initialPrompts);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialConversations[0]?.id ?? null
  );
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [systemPrompt, setSystemPrompt] = useState<string>(
    initialConversations[0]?.system_prompt ?? DEFAULT_SYSTEM_PROMPT
  );
  const [draftInput, setDraftInput] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(
    banner === "upgraded"
      ? {
          type: "success",
          text: "Welcome to ContextVault Pro! Your limit will reflect 2,000 messages/month as soon as Stripe confirms the webhook.",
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
    setSystemPrompt(DEFAULT_SYSTEM_PROMPT);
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
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    if (activeConvId === id) {
      if (next[0]) {
        selectConversation(next[0]);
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
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConvId ? { ...c, system_prompt: systemPrompt } : c
      )
    );
    return true;
  };

  const handleConversationCreated = (id: string, title: string) => {
    setActiveConvId(id);
    setConversations((prev) => {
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
            "Could not launch Stripe Checkout. Verify Stripe keys in .env.local.",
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
      {/* Brand + New Chat */}
      <div className="border-b border-zinc-800 p-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="focus:outline-none">
            <ContextVaultLogo size={26} />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 md:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-cyan-400 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </button>
      </div>

      {/* Conversations & Saved Prompts */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        <div>
          <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Conversations
          </p>
          <div className="mt-2 space-y-0.5">
            {conversations.length === 0 ? (
              <p className="px-2 py-2 text-xs text-zinc-500">
                Your chat history will appear here.
              </p>
            ) : (
              conversations.map((conv) => {
                const active = activeConvId === conv.id && activeTab === "chat";
                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => selectConversation(conv)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") selectConversation(conv);
                    }}
                    className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors cursor-pointer ${
                      active
                        ? "bg-cyan-500/10 text-cyan-200 border border-cyan-500/25"
                        : "text-zinc-400 hover:bg-[#18181B] hover:text-zinc-100 border border-transparent"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      <span className="truncate">{conv.title}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteConversation(e, conv.id)}
                      aria-label={`Delete ${conv.title}`}
                      className="rounded p-0.5 text-zinc-500 opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100 cursor-pointer"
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
              className="text-[11px] font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              Manage
            </button>
          </div>
          <div className="mt-2 space-y-1">
            {prompts.length === 0 ? (
              <button
                type="button"
                onClick={() => setPromptModalOpen(true)}
                className="flex w-full items-center gap-2 rounded-lg border border-dashed border-zinc-800 px-2.5 py-2 text-xs text-zinc-500 hover:border-zinc-700 hover:text-zinc-300 cursor-pointer"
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
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-400 transition-colors hover:bg-[#18181B] hover:text-cyan-200 cursor-pointer"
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
      <div className="border-t border-zinc-800 p-4 space-y-3">
        <div className="rounded-xl border border-zinc-800 bg-[#18181B] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-300">Monthly usage</span>
            <span className="rounded-full border border-zinc-700 bg-[#09090B] px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-300">
              {profile.plan}
            </span>
          </div>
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

          {profile.plan !== "pro" && (
            <button
              type="button"
              onClick={handleUpgrade}
              disabled={upgrading}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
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
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="rounded-lg border border-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-900 md:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav
              aria-label="Workspace views"
              className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-[#111114] p-1"
            >
              {[
                { id: "chat" as const, label: "Chat", icon: MessageSquare },
                {
                  id: "knowledge" as const,
                  label: "Knowledge Base",
                  icon: Database,
                  count: sources.length,
                },
                { id: "embed" as const, label: "Embed Widget", icon: Code2 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 cursor-pointer ${
                      active
                        ? "bg-[#18181B] text-cyan-300 border border-cyan-500/30"
                        : "text-zinc-400 hover:text-zinc-100 border border-transparent"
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

          <div className="flex items-center gap-2">
            {profile.is_admin && (
              <Link
                href="/admin"
                className="hidden items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-500/40 sm:inline-flex"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => setPromptModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Prompts</span>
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
              className="p-0.5 hover:opacity-80 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Center Panel */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          {activeTab === "chat" && (
            <ChatTab
              conversationId={activeConvId}
              systemPrompt={systemPrompt}
              messages={messages}
              loadingMessages={loadingMessages}
              sourceCount={sources.length}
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
              onUpgradeClick={handleUpgrade}
            />
          )}

          {activeTab === "knowledge" && (
            <KnowledgeTab
              sources={sources}
              plan={profile.plan}
              onSourcesChange={setSources}
              onUpgradeClick={handleUpgrade}
            />
          )}

          {activeTab === "embed" && (
            <EmbedTab
              profile={profile}
              adminConfigured={adminConfigured}
              onProfileUpdate={setProfile}
              onUpgradeClick={handleUpgrade}
            />
          )}
        </main>
      </div>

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
    </div>
  );
}
