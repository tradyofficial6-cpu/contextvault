"use client";

import React, { useEffect, useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/markdown";
import {
  FileText,
  Globe,
  Send,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

interface DemoSource {
  id: string;
  title: string;
  type: "file" | "url";
  chunks: number;
  snippet: string;
}

const DEMO_SOURCES: DemoSource[] = [
  {
    id: "specs",
    title: "Product Specs.md",
    type: "file",
    chunks: 14,
    snippet:
      "ContextVault splits uploaded documents into 800-character overlapping chunks, generates 1536-dim embeddings, and serves top-5 cosine matches via pgvector.",
  },
  {
    id: "pricing",
    title: "Pricing FAQ.pdf",
    type: "file",
    chunks: 8,
    snippet:
      "Free tier includes 50 AI messages/month and 5 knowledge sources. Pro is $19/month for 2,000 messages, unlimited documents/URLs, and white-label embeds.",
  },
  {
    id: "docs",
    title: "docs.contextvault.app/embed",
    type: "url",
    chunks: 11,
    snippet:
      "Embed your personal assistant on any site with a single iframe tag pointing to /embed/[userId]. No visitor login is required.",
  },
];

const PERSONAS = [
  { id: "concise", label: "Concise Engineer" },
  { id: "support", label: "Support Guide" },
  { id: "executive", label: "Executive Brief" },
] as const;

type PersonaId = (typeof PERSONAS)[number]["id"];

const PRESET_QUESTIONS = [
  "How does the embed widget work?",
  "What's included in the Pro plan?",
  "How are documents indexed for RAG?",
];

function buildDemoReply(
  question: string,
  persona: PersonaId
): { answer: string; citations: Array<{ title: string; score: number; snippet: string }> } {
  const q = question.toLowerCase();

  if (q.includes("pro") || q.includes("price") || q.includes("cost") || q.includes("plan") || q.includes("tier")) {
    const base =
      persona === "concise"
        ? "**Pro ($19/mo):** 2,000 AI messages/mo, unlimited documents & URLs, custom system prompts, and white-label embed widgets [Pricing FAQ.pdf]."
        : persona === "executive"
          ? "**Summary:** Upgrading from Free ($0/mo, 50 msgs, 5 sources) to **Pro ($19/mo)** expands monthly capacity 40× to 2,000 messages, removes source limits, and unlocks white-label distribution [Pricing FAQ.pdf]."
          : "I'd be happy to break that down! The **Pro plan ($19/month)** includes **2,000 AI messages per month**, **unlimited documents and URLs**, full system prompt customization, and a **white-label embed widget** without ContextVault branding [Pricing FAQ.pdf].";

    return {
      answer: base,
      citations: [
        { title: "Pricing FAQ.pdf", score: 0.94, snippet: DEMO_SOURCES[1].snippet },
        { title: "docs.contextvault.app/embed", score: 0.71, snippet: DEMO_SOURCES[2].snippet },
      ],
    };
  }

  if (q.includes("embed") || q.includes("iframe") || q.includes("widget") || q.includes("share")) {
    const base =
      persona === "concise"
        ? "Drop a single `<iframe src=\"/embed/[userId]\">` tag onto any page [docs.contextvault.app/embed]. Visitors chat without signing in, and replies count against your monthly quota."
        : persona === "executive"
          ? "**Distribution:** Any ContextVault workspace publishes immediately via a 1-line `<iframe>` pointing to `/embed/[userId]`, enabling unauthenticated visitor Q&A grounded in your vault [docs.contextvault.app/embed]."
          : "Adding your assistant anywhere takes one step! Copy the `<iframe>` snippet from your **Embed Widget** tab pointing to `/embed/[userId]` [docs.contextvault.app/embed]. Visitors don't need an account, and every response draws straight from your indexed sources [Product Specs.md].";

    return {
      answer: base,
      citations: [
        { title: "docs.contextvault.app/embed", score: 0.96, snippet: DEMO_SOURCES[2].snippet },
        { title: "Product Specs.md", score: 0.78, snippet: DEMO_SOURCES[0].snippet },
      ],
    };
  }

  const base =
    persona === "concise"
      ? "Files (`.txt`, `.md`, `.pdf`) and URLs are parsed, split into **800-char overlapping chunks**, embedded into **1536-dim vectors**, and queried via pgvector `match_context` top-5 cosine search [Product Specs.md]."
      : persona === "executive"
        ? "**Pipeline:** Ingested documents and scraped pages are chunked (800 chars, 150 overlap), embedded as 1536-dimensional vectors inside Supabase `pgvector`, and retrieved per query to ground every answer with citations [Product Specs.md]."
        : "Great question! When you upload a `.txt`, `.md`, `.pdf`, or paste a URL, ContextVault extracts the clean text, breaks it into **800-character overlapping chunks**, creates **1536-dim vector embeddings**, and stores them securely with Row-Level Security so only your assistant can search them [Product Specs.md].";

  return {
    answer: base,
    citations: [
      { title: "Product Specs.md", score: 0.95, snippet: DEMO_SOURCES[0].snippet },
      { title: "docs.contextvault.app/embed", score: 0.69, snippet: DEMO_SOURCES[2].snippet },
    ],
  };
}

const INITIAL_DEMO = buildDemoReply(PRESET_QUESTIONS[0], "concise");

export function LandingDemo() {
  const [persona, setPersona] = useState<PersonaId>("concise");
  const [activeSourceId, setActiveSourceId] = useState<string>("specs");
  const [question, setQuestion] = useState<string>(PRESET_QUESTIONS[0]);
  const [submittedQ, setSubmittedQ] = useState<string>(PRESET_QUESTIONS[0]);
  const [streamedText, setStreamedText] = useState<string>(INITIAL_DEMO.answer);
  const [citations, setCitations] = useState<
    Array<{ title: string; score: number; snippet: string }>
  >(INITIAL_DEMO.citations);
  const [isStreaming, setIsStreaming] = useState(false);
  const timerRef = useRef<number | null>(null);

  const runDemoQuery = (query: string, targetPersona: PersonaId) => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const trimmed = query.trim();
    if (!trimmed) return;

    const { answer, citations: nextCitations } = buildDemoReply(trimmed, targetPersona);
    setSubmittedQ(trimmed);
    setCitations(nextCitations);
    setStreamedText("");
    setIsStreaming(true);

    let index = 0;
    timerRef.current = window.setInterval(() => {
      index += 4;
      if (index >= answer.length) {
        setStreamedText(answer);
        setIsStreaming(false);
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      } else {
        setStreamedText(answer.slice(0, index));
      }
    }, 18);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runDemoQuery(question, persona);
  };

  return (
    <div className="relative mx-auto w-full max-w-5xl rounded-2xl border border-zinc-800/90 bg-[#18181B]/80 backdrop-blur-xl shadow-2xl shadow-black/70 overflow-hidden">
      {/* Window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#111114] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-500/70" />
          <span className="ml-2 font-mono text-xs text-zinc-400">
            contextvault / preview-workspace
          </span>
        </div>
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-500" />
          <span className="text-[11px] text-zinc-500 hidden sm:inline">System prompt:</span>
          <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090B] p-0.5">
            {PERSONAS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPersona(p.id);
                  runDemoQuery(submittedQ, p.id);
                }}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  persona === p.id
                    ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                    : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr]">
        {/* Left: Indexed Context */}
        <div className="border-b md:border-b-0 md:border-r border-zinc-800 bg-[#111114]/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Indexed Context
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="h-2.5 w-2.5" />
              pgvector ready
            </span>
          </div>

          <div className="space-y-2">
            {DEMO_SOURCES.map((source) => {
              const active = activeSourceId === source.id;
              return (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => setActiveSourceId(source.id)}
                  className={`w-full rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? "border-cyan-500/40 bg-cyan-500/5"
                      : "border-zinc-800/80 bg-[#18181B]/60 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {source.type === "url" ? (
                      <Globe className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    )}
                    <span className="truncate text-xs font-medium text-zinc-100">
                      {source.title}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    {source.chunks} chunks · 1536-dim vectors
                  </p>
                  {active && (
                    <p className="mt-2 border-t border-zinc-800/80 pt-2 text-[11px] leading-relaxed text-zinc-400">
                      {source.snippet}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Chat Preview */}
        <div className="flex min-h-[340px] flex-col justify-between p-4 sm:p-5 bg-[#09090B]/40">
          <div className="space-y-4">
            {/* Suggested prompts */}
            <div className="flex flex-wrap gap-1.5">
              {PRESET_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setQuestion(q);
                    runDemoQuery(q, persona);
                  }}
                  className="rounded-full border border-zinc-800 bg-[#18181B] px-3 py-1 text-xs text-zinc-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-200 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* User bubble */}
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-zinc-700/80 bg-[#18181B] px-4 py-2.5 text-sm text-zinc-100">
                {submittedQ}
              </div>
            </div>

            {/* Assistant bubble */}
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div className="rounded-2xl rounded-tl-sm border border-zinc-800 bg-[#111114] px-4 py-3 text-sm leading-relaxed text-zinc-200">
                  <MarkdownRenderer content={streamedText} className="text-sm leading-relaxed" />
                  {isStreaming && (
                    <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-cyan-400 align-middle" />
                  )}
                </div>

                {citations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-zinc-500">Sources:</span>
                    {citations.map((c) => (
                      <span
                        key={c.title}
                        title={c.snippet}
                        className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300"
                      >
                        <span className="truncate max-w-[180px]">{c.title}</span>
                        <span className="font-mono text-[10px] text-cyan-400/80">
                          {Math.round(c.score * 100)}%
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="mt-5 flex items-center gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about pricing, RAG indexing, or the embed widget..."
              className="flex-1 rounded-xl border border-zinc-800 bg-[#18181B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:border-cyan-500/60"
            />
            <button
              type="submit"
              aria-label="Run preview query"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500 text-zinc-950 transition-colors hover:bg-cyan-400 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
