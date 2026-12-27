"use client";

import React, { useEffect, useRef, useState } from "react";
import { Code2, Database, FileText, Globe, SlidersHorizontal, Sparkles } from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Upload your world once",
    description:
      "Drop in PDFs, Markdown docs, plain text notes, or any public URL. ContextVault strips clutter, chunks text into 800-character overlapping passages, and embeds every piece into 1536-dimensional vectors.",
    metric: "800-char overlap · pgvector HNSW",
    icon: Database,
    cardHeading: "Ingestion pipeline",
    items: [
      { label: "Product Specs.md", meta: "14 chunks indexed", type: "file" as const },
      { label: "Pricing FAQ.pdf", meta: "8 chunks indexed", type: "file" as const },
      { label: "docs.contextvault.app", meta: "11 chunks scraped", type: "url" as const },
    ],
  },
  {
    number: "02",
    title: "Shape tone & strict citations",
    description:
      "Every conversation has its own collapsible System Prompt Editor and a reusable Saved Prompts library. Top-5 matching passages are injected beneath your rules so every answer stays honest and cited.",
    metric: "Top-5 cosine match · per-chat prompts",
    icon: SlidersHorizontal,
    cardHeading: "Active system prompt",
    quote:
      "“Answer concisely in a calm, helpful tone. Cite source titles inline using [Source Title] and admit clearly when context is missing.”",
    citations: ["Product Specs.md · 95%", "Pricing FAQ.pdf · 89%"],
  },
  {
    number: "03",
    title: "Embed anywhere in one line",
    description:
      "Publish a serene, standalone chat widget at /embed/[userId] for Notion, Webflow, Framer, or any docs site. Visitors chat instantly without logging in while respecting your monthly message quota.",
    metric: "No visitor login · white-label on Pro",
    icon: Code2,
    cardHeading: "One-line HTML snippet",
    snippet: `<iframe\n  src="/embed/your-user-id"\n  style="width:100%;height:560px;border:0"\n></iframe>`,
  },
];

export function ScrollStory() {
  const [activeIndex, setActiveIndex] = useState(0);
  const stepRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const nodes = stepRefs.current.filter(Boolean) as HTMLDivElement[];
    if (nodes.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-step-index"));
            if (!Number.isNaN(idx)) setActiveIndex(idx);
          }
        }
      },
      {
        rootMargin: "-38% 0px -42% 0px",
        threshold: 0,
      }
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const current = STEPS[activeIndex] ?? STEPS[0];
  const CurrentIcon = current.icon;

  return (
    <section
      id="how-it-works"
      className="mx-auto max-w-[1160px] px-4 py-20 sm:px-6 sm:py-28 scroll-mt-20"
    >
      <div className="max-w-2xl">
        <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[#7D6C63]">
          How it works
        </p>
        <h2 className="font-editorial mt-3 text-4xl leading-[1.06] text-[#141414] sm:text-5xl">
          Three quiet steps from raw files to a living assistant.
        </h2>
      </div>

      <div className="mt-14 grid grid-cols-1 gap-12 lg:grid-cols-[1fr_480px] lg:items-start">
        {/* Scrolling narrative column */}
        <div className="space-y-8 lg:space-y-0">
          {STEPS.map((step, idx) => {
            const isActive = idx === activeIndex;
            const StepIcon = step.icon;
            return (
              <div
                key={step.number}
                data-step-index={idx}
                ref={(el) => {
                  stepRefs.current[idx] = el;
                }}
                onClick={() => setActiveIndex(idx)}
                className={`cursor-pointer border-t border-[#E6E2DA] py-10 lg:py-20 transition-all duration-500 ${
                  isActive ? "opacity-100" : "opacity-45 hover:opacity-75"
                }`}
              >
                <div className="flex items-center gap-3 text-[12px] font-mono text-[#7D6C63]">
                  <span>{step.number}</span>
                  <span className="h-[1px] w-8 bg-[#D4CEC3]" />
                  <StepIcon className="h-3.5 w-3.5" />
                </div>
                <h3 className="font-editorial mt-4 text-3xl text-[#141414] sm:text-[38px] leading-tight">
                  {step.title}
                </h3>
                <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-[#525252]">
                  {step.description}
                </p>
                <p className="mt-4 inline-flex items-center rounded-full border border-[#E6E2DA] bg-white px-3 py-1 font-mono text-[11px] text-[#525252]">
                  {step.metric}
                </p>
              </div>
            );
          })}
        </div>

        {/* Sticky misty alpine visual showcase */}
        <div className="lg:sticky lg:top-28">
          <div className="relative h-[430px] w-full overflow-hidden rounded-[24px] border border-black/[0.08] shadow-[0_28px_70px_-28px_rgba(20,20,20,0.28)]">
            <img
              src="/images/alpine-dawn.jpg"
              alt="Soft golden dawn mist over mountain valleys"
              className={`absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out ${
                activeIndex === 0
                  ? "scale-105 translate-y-0"
                  : activeIndex === 1
                    ? "scale-110 -translate-y-2"
                    : "scale-115 -translate-y-4"
              }`}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/10 to-black/50"
            />

            <div className="relative z-10 flex h-full flex-col justify-between p-6">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/30 px-3 py-1 font-mono text-[11px] text-white backdrop-blur-md">
                  Step {current.number} / 03
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md">
                  <CurrentIcon className="h-4 w-4" />
                </span>
              </div>

              <div
                key={current.number}
                className="cv-blur-in rounded-[20px] border border-white/25 bg-white/92 p-5 text-[#141414] shadow-xl backdrop-blur-xl"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7D6C63]">
                  {current.cardHeading}
                </p>

                {current.items && (
                  <ul className="mt-3 space-y-2.5">
                    {current.items.map((item) => (
                      <li
                        key={item.label}
                        className="flex items-center justify-between rounded-xl border border-[#ECE8E0] bg-[#FAF9F6] px-3.5 py-2.5"
                      >
                        <span className="inline-flex items-center gap-2 text-[13px] font-medium text-[#18181B]">
                          {item.type === "url" ? (
                            <Globe className="h-3.5 w-3.5 text-[#9B6353]" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 text-[#9B6353]" />
                          )}
                          {item.label}
                        </span>
                        <span className="font-mono text-[10px] text-[#71717A]">
                          {item.meta}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {current.quote && (
                  <div className="mt-3 space-y-3">
                    <p className="font-editorial text-[21px] leading-snug text-[#141414]">
                      {current.quote}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {current.citations?.map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1 rounded-full bg-[#F3F0EA] px-2.5 py-1 font-mono text-[10px] text-[#3F3F46]"
                        >
                          <Sparkles className="h-2.5 w-2.5 text-[#9B6353]" />
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {current.snippet && (
                  <pre className="mt-3 overflow-x-auto rounded-xl bg-[#141414] p-3.5 font-mono text-[11px] leading-relaxed text-[#E7E5E0]">
                    <code>{current.snippet}</code>
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
