"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, Globe, Send, SlidersHorizontal, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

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

function buildReply(
  question: string,
  persona: PersonaId
): { answer: string; citations: Array<{ title: string; score: number; snippet: string }> } {
  const q = question.toLowerCase();

  if (q.includes("pro") || q.includes("price") || q.includes("cost") || q.includes("plan")) {
    const answer =
      persona === "concise"
        ? "**Pro ($19/mo):** 2,000 AI messages/mo, unlimited documents & URLs, custom system prompts, and white-label embed widgets `[Pricing FAQ.pdf]`."
        : persona === "executive"
          ? "**Summary:** Moving from Free ($0/mo, 50 msgs, 5 sources) to **Pro ($19/mo)** expands capacity 40× to 2,000 messages, removes source limits, and unlocks white-label distribution `[Pricing FAQ.pdf]`."
          : "Happy to walk through it! The **Pro plan ($19/month)** includes **2,000 AI messages per month**, **unlimited documents and URLs**, full system prompt customization, and a **white-label embed widget** without branding `[Pricing FAQ.pdf]`.";
    return {
      answer,
      citations: [
        { title: "Pricing FAQ.pdf", score: 0.94, snippet: DEMO_SOURCES[1].snippet },
        { title: "docs.contextvault.app/embed", score: 0.71, snippet: DEMO_SOURCES[2].snippet },
      ],
    };
  }

  if (q.includes("embed") || q.includes("iframe") || q.includes("widget")) {
    const answer =
      persona === "concise"
        ? "Drop a single `<iframe src=\"/embed/[userId]\">` tag onto any page `[docs.contextvault.app/embed]`. Visitors chat without signing in, and replies count against your monthly quota."
        : persona === "executive"
          ? "**Distribution:** Every workspace publishes via a 1-line `<iframe>` pointing to `/embed/[userId]`, enabling unauthenticated visitor Q&A grounded strictly in your vault `[docs.contextvault.app/embed]`."
          : "Adding your assistant takes seconds! Copy the `<iframe>` snippet from your **Embed Widget** tab pointing to `/embed/[userId]` `[docs.contextvault.app/embed]`. Visitors don't need an account, and every answer stays grounded in your indexed sources `[Product Specs.md]`.";
    return {
      answer,
      citations: [
        { title: "docs.contextvault.app/embed", score: 0.96, snippet: DEMO_SOURCES[2].snippet },
        { title: "Product Specs.md", score: 0.78, snippet: DEMO_SOURCES[0].snippet },
      ],
    };
  }

  const answer =
    persona === "concise"
      ? "Files (`.txt`, `.md`, `.pdf`) and URLs are parsed, split into **800-char overlapping chunks**, embedded into **1536-dim vectors**, and queried via pgvector `match_context` top-5 cosine search `[Product Specs.md]`."
      : persona === "executive"
        ? "**Pipeline:** Ingested documents and scraped URLs are chunked (800 chars, 150 overlap), embedded as 1536-dimensional vectors in Supabase `pgvector`, and retrieved per query for cited answers `[Product Specs.md]`."
        : "When you upload a `.txt`, `.md`, `.pdf`, or paste a URL, ContextVault extracts the clean text, splits it into **800-character overlapping chunks**, creates **1536-dim vector embeddings**, and isolates them with Row-Level Security so only your assistant searches them `[Product Specs.md]`.";

  return {
    answer,
    citations: [
      { title: "Product Specs.md", score: 0.95, snippet: DEMO_SOURCES[0].snippet },
      { title: "docs.contextvault.app/embed", score: 0.69, snippet: DEMO_SOURCES[2].snippet },
    ],
  };
}

const INITIAL_REPLY = buildReply(PRESET_QUESTIONS[0], "concise");

export function EditorialDemo() {
  const [persona, setPersona] = useState<PersonaId>("concise");
  const [activeSourceId, setActiveSourceId] = useState<string>("specs");
  const [question, setQuestion] = useState<string>(PRESET_QUESTIONS[0]);
  const [submittedQ, setSubmittedQ] = useState<string>(PRESET_QUESTIONS[0]);
  const [streamedText, setStreamedText] = useState<string>(INITIAL_REPLY.answer);
  const [citations, setCitations] = useState(INITIAL_REPLY.citations);
  const [isStreaming, setIsStreaming] = useState(false);
  const timerRef = useRef<number | null>(null);

  const runDemo = (query: string, targetPersona: PersonaId) => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const trimmed = query.trim();
    if (!trimmed) return;
    const { answer, citations: nextCitations } = buildReply(trimmed, targetPersona);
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
    }, 16);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  return (
    <div className="overflow-hidden rounded-[24px] border border-[#E6E2DA] bg-white shadow-[0_24px_70px_-32px_rgba(20,20,20,0.16)]">
      {/* Top chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE8E0] bg-[#FAF9F6] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D8D3C9]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D8D3C9]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#B4634D]/80" />
          <span className="ml-2 font-mono text-[11px] text-[#7D6C63]">
            contextvault / interactive-preview
          </span>
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#8A7D74]" />
          <div className="flex items-center gap-1 rounded-full border border-[#E6E2DA] bg-white p-0.5">
            {PERSONAS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPersona(p.id);
                  runDemo(submittedQ, p.id);
                }}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  persona === p.id
                    ? "bg-[#141414] text-white"
                    : "text-[#525252] hover:text-[#141414]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-[270px_1fr]">
        <div className="border-b md:border-b-0 md:border-r border-[#ECE8E0] bg-[#FAF9F6]/65 p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7D6C63]">
              Indexed context
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200/80">
              <CheckCircle2 className="h-2.5 w-2.5" />
              pgvector
            </span>
          </div>

          <div className="space-y-2.5">
            {DEMO_SOURCES.map((source) => {
              const active = activeSourceId === source.id;
              return (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => setActiveSourceId(source.id)}
                  className={`w-full rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? "border-[#141414]/25 bg-white shadow-sm"
                      : "border-[#EAE6DE] bg-white/60 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {source.type === "url" ? (
                      <Globe className="h-3.5 w-3.5 shrink-0 text-[#9B6353]" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#9B6353]" />
                    )}
                    <span className="truncate text-[13px] font-medium text-[#141414]">
                      {source.title}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-[#7D6C63]">
                    {source.chunks} chunks · 1536 dims
                  </p>
                  {active && (
                    <p className="mt-2 border-t border-[#F0ECE4] pt-2 text-[11px] leading-relaxed text-[#525252]">
                      {source.snippet}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex min-h-[340px] flex-col justify-between p-5 sm:p-6">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {PRESET_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setQuestion(q);
                    runDemo(q, persona);
                  }}
                  className="rounded-full border border-[#E6E2DA] bg-[#FAF9F6] px-3.5 py-1.5 text-[12px] text-[#3F3F46] transition-colors hover:border-[#141414]/35 hover:text-[#141414] cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-[18px] rounded-br-sm bg-[#141414] px-4 py-2.5 text-[14px] text-[#FAF9F6]">
                {submittedQ}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E6E2DA] bg-[#FAF9F6] text-[#9B6353]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="rounded-[18px] rounded-tl-sm border border-[#EAE6DE] bg-[#FAF9F6] px-4 py-3 cv-prose-light">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {streamedText}
                  </ReactMarkdown>
                  {isStreaming && (
                    <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[#9B6353] align-middle" />
                  )}
                </div>

                {citations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#7D6C63]">Sources:</span>
                    {citations.map((c) => (
                      <span
                        key={c.title}
                        title={c.snippet}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E2DA] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#27272A]"
                      >
                        <span>{c.title}</span>
                        <span className="font-mono text-[10px] text-[#9B6353]">
                          {Math.round(c.score * 100)}%
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runDemo(question, persona);
            }}
            className="mt-5 flex items-center gap-2 rounded-full border border-[#E6E2DA] bg-[#FAF9F6] p-1.5 pl-4 focus-within:border-[#141414]/40"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about pricing, RAG indexing, or embeds..."
              className="flex-1 bg-transparent text-[13px] text-[#141414] placeholder:text-[#8A7D74] outline-none"
            />
            <button
              type="submit"
              aria-label="Run preview query"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#141414] text-white transition-colors hover:bg-[#2E2E2E] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
