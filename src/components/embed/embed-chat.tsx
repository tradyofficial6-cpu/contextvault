"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  FileText,
  Globe,
  Loader2,
  Mail,
  Send,
  Sparkles,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/markdown";
import type { PublicWidgetConfig, SourceCitation } from "@/types/database";

interface EmbedMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceCitation[];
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
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

export function EmbedChat({ config }: { config: PublicWidgetConfig }) {
  const [messages, setMessages] = useState<EmbedMessage[]>([
    {
      id: "greeting",
      role: "assistant",
      content: config.greeting,
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);

  // Email Lead Gate state
  const [visitorEmail, setVisitorEmail] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  const sessionIdRef = useRef<string>("visitor");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    sessionIdRef.current =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `visitor-${Math.random().toString(36).slice(2, 10)}`;

    let savedEmail: string | null = null;
    try {
      savedEmail = window.sessionStorage.getItem(`cv-lead-${config.vaultId}`);
    } catch {
      // sessionStorage may be blocked inside restricted iframes
    }
    if (savedEmail) {
      const value = savedEmail;
      const t = window.setTimeout(() => setVisitorEmail(value), 0);
      return () => window.clearTimeout(t);
    }
  }, [config.vaultId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned || !cleaned.includes("@")) {
      setLeadError("Please enter a valid email address.");
      return;
    }
    setSubmittingLead(true);
    setLeadError(null);
    try {
      const res = await fetch("/api/embed/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vaultId: config.vaultId,
          email: cleaned,
          sessionId: sessionIdRef.current,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not unlock chat.");
      }
      setVisitorEmail(cleaned);
      try {
        window.sessionStorage.setItem(`cv-lead-${config.vaultId}`, cleaned);
      } catch {
        // ignore storage errors
      }
    } catch (err) {
      setLeadError(
        err instanceof Error ? err.message : "Could not save your email."
      );
    } finally {
      setSubmittingLead(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = input.trim();
    if (!content || streaming) return;

    setError(null);
    setInput("");

    const userMsg: EmbedMessage = {
      id: `u-${messages.length + 1}`,
      role: "user",
      content,
    };
    const assistantId = `a-${messages.length + 1}`;
    const assistantMsg: EmbedMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      sources: [],
    };

    const nextBase = [...messages, userMsg, assistantMsg];
    setMessages(nextBase);
    setStreaming(true);

    try {
      const res = await fetch("/api/embed/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vaultId: config.vaultId,
          message: content,
          conversationId,
          sessionId: sessionIdRef.current,
          visitorEmail,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Request failed (${res.status}).`);
      }

      const convHeader = res.headers.get("X-ContextVault-Conversation-Id");
      if (convHeader) setConversationId(convHeader);
      const citations =
        decodeHeaderJson<SourceCitation[]>(
          res.headers.get("X-ContextVault-Sources")
        ) ?? [];

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Empty response stream.");

      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setMessages(
          nextBase.map((m) =>
            m.id === assistantId
              ? { ...m, content: accumulated, sources: citations }
              : m
          )
        );
      }
      accumulated += decoder.decode();
      setMessages(
        nextBase.map((m) =>
          m.id === assistantId
            ? { ...m, content: accumulated, sources: citations }
            : m
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reach assistant."
      );
      setMessages(nextBase.slice(0, -1));
    } finally {
      setStreaming(false);
    }
  };

  const gateLocked = config.requireEmailGate && !visitorEmail;

  return (
    <div className="flex h-screen w-full flex-col bg-[#09090B] text-zinc-100">
      {/* Compact borderless widget header */}
      <header className="flex shrink-0 items-center gap-2.5 border-b border-zinc-800/80 bg-[#111114] px-4 py-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-zinc-100">
            {config.title}
          </h1>
          <p className="text-[11px] text-zinc-500">
            {config.hasKnowledge
              ? "Grounded in indexed knowledge"
              : "Online · Ready to chat"}
          </p>
        </div>
      </header>

      {gateLocked ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="w-full max-w-xs space-y-4 rounded-2xl border border-zinc-800 bg-[#18181B] p-6 shadow-xl">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Enter your email to start chatting
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {config.greeting}
              </p>
            </div>
            <form onSubmit={handleLeadSubmit} className="space-y-2.5">
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
              {leadError && (
                <p className="text-[11px] text-red-400">{leadError}</p>
              )}
              <button
                type="submit"
                disabled={submittingLead}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-cyan-400 disabled:opacity-60"
              >
                {submittingLead ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    Start chatting
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </form>
          </div>
          {config.showBranding && (
            <p className="mt-4 text-[10px] text-zinc-500">
              Powered by{" "}
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-cyan-400 hover:text-cyan-300"
              >
                ContextVault
              </a>
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-4">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={
                      isUser
                        ? "max-w-[85%] rounded-2xl rounded-tr-sm border border-zinc-700 bg-[#18181B] px-3.5 py-2 text-sm text-zinc-100 whitespace-pre-wrap"
                        : "max-w-[92%] rounded-2xl rounded-tl-sm border border-zinc-800 bg-[#111114] px-3.5 py-2.5 text-sm text-zinc-100"
                    }
                  >
                    {isUser ? (
                      msg.content
                    ) : msg.content ? (
                      <MarkdownRenderer content={msg.content} />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                        Thinking…
                      </span>
                    )}
                  </div>

                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {msg.sources.slice(0, 3).map((src, idx) => (
                        <span
                          key={`${msg.id}-${src.id}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2 py-0.5 text-[10px] text-cyan-300"
                        >
                          {src.source_type === "url" ? (
                            <Globe className="h-2.5 w-2.5" />
                          ) : (
                            <FileText className="h-2.5 w-2.5" />
                          )}
                          <span className="max-w-[140px] truncate">{src.title}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="shrink-0 border-t border-zinc-800/80 bg-[#09090B] p-3">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question..."
                className="flex-1 rounded-xl border border-zinc-800 bg-[#18181B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-cyan-500/60"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-cyan-500 text-zinc-950 transition-colors hover:bg-cyan-400 disabled:opacity-40"
              >
                {streaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </form>

            {config.showBranding && (
              <p className="mt-2 text-center text-[10px] text-zinc-500">
                Powered by{" "}
                <a
                  href="/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-cyan-400 hover:text-cyan-300"
                >
                  ContextVault
                </a>
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
