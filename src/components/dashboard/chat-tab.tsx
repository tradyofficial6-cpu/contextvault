"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Loader2,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  User,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/markdown";
import type { ChatMessage, SourceCitation } from "@/types/database";

interface ChatTabProps {
  vaultId: string;
  vaultName: string;
  byokActive: boolean;
  conversationId: string | null;
  systemPrompt: string;
  messages: ChatMessage[];
  loadingMessages: boolean;
  sourceCount: number;
  draftInput: string;
  onDraftInputChange: (val: string) => void;
  onSystemPromptChange: (val: string) => void;
  onSaveSystemPrompt: () => Promise<boolean>;
  onMessagesChange: (messages: ChatMessage[]) => void;
  onConversationCreated: (id: string, title: string) => void;
  onUsageUpdate: (usage: { messages_used: number; message_limit: number; plan: "free" | "pro" }) => void;
  onOpenKnowledge: () => void;
  onOpenPrompts: () => void;
  onUpgradeClick: () => void;
}

function decodeHeaderJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const normalized = raw.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      "="
    );
    const binary = window.atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

const STARTER_PROMPTS = [
  "Summarize the key takeaways from my uploaded documents.",
  "List the most important action items or facts with citations.",
  "What topics are covered in my knowledge base?",
];

let tempIdSeq = 0;
function nextTempId(prefix: string): string {
  tempIdSeq += 1;
  return `${prefix}-${tempIdSeq}`;
}

export function ChatTab({
  vaultId,
  vaultName,
  byokActive,
  conversationId,
  systemPrompt,
  messages,
  loadingMessages,
  sourceCount,
  draftInput,
  onDraftInputChange,
  onSystemPromptChange,
  onSaveSystemPrompt,
  onMessagesChange,
  onConversationCreated,
  onUsageUpdate,
  onOpenKnowledge,
  onOpenPrompts,
  onUpgradeClick,
}: ChatTabProps) {
  const [promptDrawerOpen, setPromptDrawerOpen] = useState(false);
  const [savingPrompt, setSavingPrompt] = useState(false);
  const [savedPromptBadge, setSavedPromptBadge] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaBlocked, setQuotaBlocked] = useState(false);
  const [expandedCitationKey, setExpandedCitationKey] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const handleSavePrompt = async () => {
    setSavingPrompt(true);
    const ok = await onSaveSystemPrompt();
    setSavingPrompt(false);
    if (ok) {
      setSavedPromptBadge(true);
      window.setTimeout(() => setSavedPromptBadge(false), 2000);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? draftInput).trim();
    if (!content || streaming) return;

    setError(null);
    setQuotaBlocked(false);
    onDraftInputChange("");

    const tempUserId = nextTempId("user");
    const tempAssistantId = nextTempId("assistant");
    const now = new Date().toISOString();

    const userMsg: ChatMessage = {
      id: tempUserId,
      conversation_id: conversationId ?? "pending",
      user_id: "",
      role: "user",
      content,
      sources: [],
      created_at: now,
    };

    const assistantMsg: ChatMessage = {
      id: tempAssistantId,
      conversation_id: conversationId ?? "pending",
      user_id: "",
      role: "assistant",
      content: "",
      sources: [],
      created_at: now,
    };

    const baseMessages = [...messagesRef.current, userMsg, assistantMsg];
    onMessagesChange(baseMessages);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          vaultId,
          conversationId,
          message: content,
          systemPrompt,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (errData.code === "QUOTA_EXCEEDED") {
          setQuotaBlocked(true);
          if (errData.usage) onUsageUpdate(errData.usage);
        }
        throw new Error(errData.error || `Request failed (${res.status}).`);
      }

      const nextConvId = res.headers.get("X-ContextVault-Conversation-Id");
      const nextConvTitle = decodeHeaderJson<string>(
        res.headers.get("X-ContextVault-Conversation-Title")
      );
      const citations =
        decodeHeaderJson<SourceCitation[]>(
          res.headers.get("X-ContextVault-Sources")
        ) ?? [];
      const usage = decodeHeaderJson<{
        messages_used: number;
        message_limit: number;
        plan: "free" | "pro";
      }>(res.headers.get("X-ContextVault-Usage"));

      if (usage) onUsageUpdate(usage);
      if (nextConvId) {
        onConversationCreated(nextConvId, nextConvTitle || content.slice(0, 48));
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Streaming response body was empty.");

      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });

        onMessagesChange(
          baseMessages.map((m) =>
            m.id === tempAssistantId
              ? {
                  ...m,
                  conversation_id: nextConvId ?? m.conversation_id,
                  content: accumulated,
                  sources: citations,
                }
              : m
          )
        );
      }

      accumulated += decoder.decode();
      onMessagesChange(
        baseMessages.map((m) =>
          m.id === tempAssistantId
            ? {
                ...m,
                conversation_id: nextConvId ?? m.conversation_id,
                content: accumulated || "*(No response text returned.)*",
                sources: citations,
              }
            : m
        )
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to send message.");
      onMessagesChange(messagesRef.current.slice(0, -1));
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Collapsible System Prompt Editor Drawer */}
      <div className="border-b border-zinc-800 bg-[#111114]/70">
        <button
          type="button"
          onClick={() => setPromptDrawerOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs transition-colors hover:bg-[#18181B] sm:px-6 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 font-medium text-zinc-300">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            System Prompt Editor
            <span className="hidden max-w-md truncate font-normal text-zinc-500 sm:inline">
              — {systemPrompt.slice(0, 72)}
              {systemPrompt.length > 72 ? "…" : ""}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-zinc-500">
            {savedPromptBadge && (
              <span className="text-emerald-400">Saved</span>
            )}
            {promptDrawerOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {promptDrawerOpen && (
          <div className="border-t border-zinc-800/80 bg-[#0d0d10] px-4 py-3.5 sm:px-6">
            <textarea
              rows={3}
              value={systemPrompt}
              onChange={(e) => onSystemPromptChange(e.target.value)}
              placeholder="Customize instructions for how this conversation answers using your knowledge base..."
              className="w-full resize-y rounded-xl border border-zinc-800 bg-[#18181B] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-zinc-500">
                Top 5 matching <code className="font-mono text-zinc-400">pgvector</code>{" "}
                chunks are automatically injected beneath this prompt on every turn.
              </p>
              <button
                type="button"
                onClick={handleSavePrompt}
                disabled={savingPrompt || !conversationId}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/25 disabled:opacity-50 cursor-pointer"
              >
                {savingPrompt ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {conversationId ? "Save to Conversation" : "Will save on first message"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {loadingMessages ? (
            <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-400" />
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-zinc-100">
                Chat with {vaultName}
              </h2>
              {byokActive && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  BYOK active · Unlimited quota
                </span>
              )}
              <p className="mt-1.5 max-w-md text-sm text-zinc-400">
                {sourceCount > 0
                  ? `${sourceCount} knowledge source${
                      sourceCount === 1 ? "" : "s"
                    } indexed and ready for vector retrieval.`
                  : "Upload your first document or URL in the Knowledge Base tab for grounded answers with citations."}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => sendMessage(starter)}
                    className="rounded-xl border border-zinc-800 bg-[#18181B] px-3.5 py-2 text-xs text-zinc-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-200 cursor-pointer"
                  >
                    {starter}
                  </button>
                ))}
              </div>

              {sourceCount === 0 && (
                <button
                  type="button"
                  onClick={onOpenKnowledge}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Add knowledge sources
                </button>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                      <Sparkles className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`min-w-0 max-w-[88%] space-y-2.5 sm:max-w-[82%] ${
                      isUser ? "items-end" : "flex-1"
                    }`}
                  >
                    <div
                      className={
                        isUser
                          ? "rounded-2xl rounded-tr-sm border border-zinc-700 bg-[#18181B] px-4 py-2.5 text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap"
                          : "rounded-2xl rounded-tl-sm border border-zinc-800 bg-[#111114] px-4 py-3 text-sm text-zinc-100"
                      }
                    >
                      {isUser ? (
                        msg.content
                      ) : msg.content ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : (
                        <span className="inline-flex items-center gap-2 text-xs text-zinc-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                          Searching knowledge base & streaming…
                        </span>
                      )}
                    </div>

                    {/* Source Citation Badges */}
                    {!isUser &&
                      Array.isArray(msg.sources) &&
                      msg.sources.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-zinc-500 mr-1">
                              Sources:
                            </span>
                            {msg.sources.map((src, idx) => {
                              const citeKey = `${msg.id}-${src.id}-${idx}`;
                              const expanded = expandedCitationKey === citeKey;
                              return (
                                <button
                                  key={citeKey}
                                  type="button"
                                  onClick={() =>
                                    setExpandedCitationKey(expanded ? null : citeKey)
                                  }
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                    expanded
                                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                                      : "border-cyan-500/25 bg-cyan-500/10 text-cyan-300 hover:border-cyan-400/60"
                                  }`}
                                >
                                  {src.source_type === "url" ? (
                                    <Globe className="h-3 w-3 shrink-0" />
                                  ) : (
                                    <FileText className="h-3 w-3 shrink-0" />
                                  )}
                                  <span className="max-w-[170px] truncate">
                                    {src.title}
                                  </span>
                                  <span className="font-mono text-[10px] text-cyan-400/80">
                                    {Math.round(src.similarity * 100)}%
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {msg.sources.map((src, idx) => {
                            const citeKey = `${msg.id}-${src.id}-${idx}`;
                            if (expandedCitationKey !== citeKey || !src.excerpt) {
                              return null;
                            }
                            return (
                              <div
                                key={`${citeKey}-detail`}
                                className="rounded-xl border border-zinc-800 bg-[#18181B] px-3.5 py-2.5 text-xs text-zinc-300"
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                                  <span className="font-medium text-cyan-300">
                                    {src.title}
                                  </span>
                                  <span className="font-mono">
                                    {Math.round(src.similarity * 100)}% cosine similarity
                                  </span>
                                </div>
                                <p className="mt-1 leading-relaxed text-zinc-400">
                                  &ldquo;{src.excerpt}&rdquo;
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                  </div>

                  {isUser && (
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-[#18181B] text-zinc-300">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mx-4 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200 sm:mx-6">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            {error}
          </span>
          {quotaBlocked && (
            <button
              type="button"
              onClick={onUpgradeClick}
              className="rounded-lg bg-cyan-500 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 cursor-pointer"
            >
              Upgrade to Pro
            </button>
          )}
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-zinc-800 bg-[#09090B]/95 px-4 py-3.5 sm:px-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-zinc-800 bg-[#18181B] p-2 transition-colors focus-within:border-cyan-500/60"
        >
          <button
            type="button"
            onClick={onOpenPrompts}
            title="Insert saved prompt"
            aria-label="Insert saved prompt"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-cyan-300 cursor-pointer"
          >
            <BookOpen className="h-4 w-4" />
          </button>

          <textarea
            rows={1}
            value={draftInput}
            onChange={(e) => onDraftInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask a question grounded in your knowledge base..."
            className="max-h-36 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none"
          />

          {streaming ? (
            <button
              type="button"
              onClick={handleStop}
              aria-label="Stop streaming"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!draftInput.trim()}
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500 text-zinc-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
        <p className="mt-1.5 text-center text-[11px] text-zinc-600">
          Press Enter to send · Shift+Enter for newline
        </p>
      </div>
    </div>
  );
}
